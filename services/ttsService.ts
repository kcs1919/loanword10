import { GoogleGenAI } from "@google/genai";

// Audio context singleton
let audioContext: AudioContext | null = null;

// Initialize or get the AudioContext
// IMPORTANT: This should be called directly inside a click event handler first.
export const getAudioContext = (): AudioContext => {
  if (!audioContext) {
    // Create context without arguments to use system default sample rate (best for mobile)
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioContext;
};

// "Unlock" function to be called on the first user interaction (e.g., Start button)
// This plays a silent sound to force the browser to accept audio from this context later.
export const unlockAudioContext = async () => {
  const ctx = getAudioContext();
  
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }

  // Create a tiny empty buffer using the context's native sample rate
  const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(0);
  
  return ctx;
};

// Helper to decode base64
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Helper to decode raw audio data
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  // Use byteOffset/byteLength for safety when creating the view
  const dataInt16 = new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2);
  const frameCount = dataInt16.length / numChannels;
  
  // Create a buffer at the SOURCE sample rate (24000Hz for Gemini).
  // The context (running at system rate, e.g., 44.1kHz or 48kHz) will automatically handle resampling.
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      // Convert PCM 16-bit integers (-32768 to 32767) to Float32 (-1.0 to 1.0)
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

export const playThaiPronunciation = async (text: string): Promise<void> => {
  try {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      console.warn("No API Key available for Gemini TTS");
      fallbackTTS(text);
      return;
    }

    const ctx = getAudioContext();
    
    // Ensure context is running. 
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // Retry wrapper to handle transient network issues or timeouts
    const generateWithRetry = async (attempts = 2) => {
      for (let i = 0; i < attempts; i++) {
        try {
          const apiCall = ai.models.generateContent({
            model: "gemini-2.5-flash-preview-tts",
            contents: [{ parts: [{ text: text }] }],
            config: {
              // Use string 'AUDIO' instead of Enum to avoid ESM bundling issues in browser
              responseModalities: ['AUDIO'], 
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Kore' }, 
                },
              },
            },
          });

          // Increased timeout to 20 seconds for mobile networks
          const timeout = new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error("API timeout")), 20000)
          );

          const response = await Promise.race([apiCall, timeout]);
          return response;
        } catch (e) {
          if (i === attempts - 1) throw e;
          console.warn(`TTS attempt ${i + 1} failed, retrying...`, e);
          // Small delay before retry
          await new Promise(r => setTimeout(r, 500));
        }
      }
      throw new Error("All retry attempts failed");
    };

    const response = await generateWithRetry();
    const candidate = (response as any).candidates?.[0];
    
    // Check for inline data
    const base64Audio = candidate?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      // If audio is missing, check if there's a text response (might be an error/refusal)
      const textPart = candidate?.content?.parts?.[0]?.text;
      if (textPart) {
        console.error("Gemini returned text instead of audio:", textPart);
      }
      console.error("Gemini response missing audio data. Full candidate:", candidate);
      throw new Error("No audio data returned from Gemini.");
    }

    const audioBytes = decode(base64Audio);
    const audioBuffer = await decodeAudioData(audioBytes, ctx);
    
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    source.start(0);

  } catch (error) {
    console.error("Gemini TTS failed, falling back to browser TTS:", error);
    fallbackTTS(text);
  }
};

const fallbackTTS = (text: string) => {
  if (!('speechSynthesis' in window)) return;
  
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'th-TH'; 
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
};