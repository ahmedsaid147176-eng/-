import React, { useEffect, useRef, useState } from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import { BackgroundMusicConfig } from '../types';

interface BackgroundMusicPlayerProps {
  music?: BackgroundMusicConfig;
}

export const BackgroundMusicPlayer: React.FC<BackgroundMusicPlayerProps> = ({ music }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [userMuted, setUserMuted] = useState(false);
  const [showNoSongTip, setShowNoSongTip] = useState(false);

  const activeUrl = music?.enabled && music?.url ? music.url : '';
  const targetVolume = typeof music?.volume === 'number' ? music.volume : 0.45;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = targetVolume;

    if (!activeUrl) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setIsPlaying(false);
      return;
    }

    if (audio.getAttribute('data-url') !== activeUrl) {
      audio.src = activeUrl;
      audio.setAttribute('data-url', activeUrl);
      audio.load();
    }

    if (userMuted) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    let cleanedUp = false;

    const unlockOnGesture = () => {
      if (cleanedUp || userMuted) return;
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          removeGestureListeners();
        })
        .catch(() => {});
    };

    const removeGestureListeners = () => {
      window.removeEventListener('pointerdown', unlockOnGesture, true);
      window.removeEventListener('touchstart', unlockOnGesture, true);
      window.removeEventListener('keydown', unlockOnGesture, true);
    };

    audio
      .play()
      .then(() => {
        if (!cleanedUp) setIsPlaying(true);
      })
      .catch(() => {
        if (!cleanedUp) {
          setIsPlaying(false);
          window.addEventListener('pointerdown', unlockOnGesture, true);
          window.addEventListener('touchstart', unlockOnGesture, true);
          window.addEventListener('keydown', unlockOnGesture, true);
        }
      });

    return () => {
      cleanedUp = true;
      removeGestureListeners();
    };
  }, [activeUrl, targetVolume, userMuted]);

  const toggleMusic = () => {
    if (!activeUrl) {
      setShowNoSongTip((v) => !v);
      window.setTimeout(() => setShowNoSongTip(false), 3200);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setUserMuted(true);
      setIsPlaying(false);
    } else {
      setUserMuted(false);
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    }
  };

  return (
    <div className="relative">
      <audio ref={audioRef} loop preload="auto" playsInline />
      <button
        type="button"
        onClick={toggleMusic}
        title={music?.title || 'التحكم بالموسيقى'}
        aria-label={isPlaying ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى'}
        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
          !activeUrl
            ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
            : isPlaying
              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm'
              : 'bg-white/95 hover:bg-white text-slate-900 shadow-sm'
        }`}
      >
        {!activeUrl ? (
          <Music className="w-4 h-4 shrink-0" />
        ) : isPlaying ? (
          <Volume2 className="w-4 h-4 shrink-0" />
        ) : (
          <VolumeX className="w-4 h-4 shrink-0" />
        )}
        <span>
          {!activeUrl ? 'الموسيقى' : isPlaying ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى'}
        </span>
      </button>

      {showNoSongTip && !activeUrl && (
        <div className="absolute left-0 top-12 z-50 w-56 rounded-xl bg-slate-900 text-white border border-white/15 p-3 text-xs font-medium shadow-xl text-right">
          لم يتم رفع أغنية بعد — أضفها من <strong>الإدارة ← أغنية الخلفية</strong>.
        </div>
      )}
    </div>
  );
};
