import React, { useState } from 'react';
import { playThaiPronunciation, unlockAudioContext } from '../services/ttsService';

interface AudioButtonProps {
  text: string;
  autoPlay?: boolean;
}

const AudioButton: React.FC<AudioButtonProps> = ({ text, autoPlay = false }) => {
  const [isPlaying, setIsPlaying] = useState(false);

  React.useEffect(() => {
    let mounted = true;
    if (autoPlay) {
      const runAutoPlay = async () => {
        if (mounted) await handlePlay();
      };
      runAutoPlay();
    }
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const handlePlay = async () => {
    if (isPlaying) return;
    
    // Explicitly unlock/resume context on click
    unlockAudioContext().catch(() => {});

    try {
      setIsPlaying(true);
      await playThaiPronunciation(text);
      // Keep visual state briefly for feedback
      await new Promise(resolve => setTimeout(resolve, 1000));
    } catch (error) {
      console.error("Audio playback error:", error);
    } finally {
      setIsPlaying(false);
    }
  };

  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation(); // Stop propagation to prevent double triggering
        handlePlay();
      }}
      disabled={isPlaying}
      type="button" 
      className={`
        flex items-center justify-center gap-2 px-6 py-4 rounded-full text-white font-medium shadow-lg transition-all transform active:scale-95
        ${isPlaying ? 'bg-indigo-400 cursor-wait' : 'bg-indigo-600 hover:bg-indigo-700 hover:shadow-xl'}
      `}
    >
      {isPlaying ? (
        <span className="flex space-x-1">
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_0ms]"></span>
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_200ms]"></span>
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_400ms]"></span>
        </span>
      ) : (
        <>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
            <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM18.584 5.106a.75.75 0 011.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 11-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 011.06-1.06 4.25 4.25 0 010 6.014.75.75 0 01-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 010-1.06z" />
            <path d="M16.463 8.288a.75.75 0 011.06 0 2.75 2.75 0 010 3.892.75.75 0 01-1.06-1.06 1.25 1.25 0 000-1.772.75.75 0 010-1.06z" />
          </svg>
          <span>듣기</span>
        </>
      )}
    </button>
  );
};

export default AudioButton;