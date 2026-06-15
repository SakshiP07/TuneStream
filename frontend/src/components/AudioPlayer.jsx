import React, { useState } from 'react';
import {
  Play, Pause, SkipForward, SkipBack,
  Repeat, Volume2, Volume1, VolumeX, Music,
} from 'lucide-react';
import { useAudio } from '../context/AudioContext';
import { mediaUrl } from '../api/client';

function formatTime(secs) {
  if (!secs || isNaN(secs) || !isFinite(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function VolumeIcon({ vol }) {
  if (vol === 0) return <VolumeX size={16} />;
  if (vol < 0.5) return <Volume1 size={16} />;
  return <Volume2 size={16} />;
}

export default function AudioPlayer() {
  const {
    currentSong, isPlaying, currentTime, duration,
    volume, setVolume,
    isLooping, setIsLooping,
    togglePlay, handleNext, handlePrev, seek,
  } = useAudio();

  const [imgError, setImgError] = useState(false);

  if (!currentSong) return null;

  const coverSrc = currentSong.cover_image && !imgError
    ? mediaUrl(currentSong.cover_image)
    : null;

  // Use actual audio duration; fall back to DB value only until metadata loads
  const displayDuration = duration > 0 ? duration : (currentSong.duration || 0);
  const progressPct = displayDuration > 0
    ? Math.min(100, (currentTime / displayDuration) * 100)
    : 0;

  return (
    <footer className="player-bar">

      {/* ── Left: artwork + track info ─────────────────────── */}
      <div className="player-left">
        <div className="player-thumb">
          {coverSrc ? (
            <img
              src={coverSrc}
              alt={currentSong.title}
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="player-thumb-fallback">
              <Music size={18} />
            </div>
          )}
        </div>
        <div className="player-track-info">
          <span className="player-track-title" title={currentSong.title}>
            {currentSong.title}
          </span>
          <span className="player-track-artist" title={currentSong.artist}>
            {currentSong.artist}
          </span>
        </div>
      </div>

      {/* ── Center: transport controls + progress bar ──────── */}
      <div className="player-center">
        <div className="player-buttons">
          <button
            className={`player-icon-btn${isLooping ? ' player-icon-btn--active' : ''}`}
            onClick={() => setIsLooping(!isLooping)}
            title={isLooping ? 'Repeat On — click to turn off' : 'Repeat Off'}
            aria-label="Toggle repeat"
          >
            <Repeat size={15} />
          </button>

          <button
            className="player-icon-btn"
            onClick={handlePrev}
            title="Previous / Restart"
            aria-label="Previous track"
          >
            <SkipBack size={18} fill="currentColor" />
          </button>

          <button
            className="player-play-btn"
            onClick={togglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying
              ? <Pause size={17} fill="currentColor" />
              : <Play  size={17} fill="currentColor" />}
          </button>

          <button
            className="player-icon-btn"
            onClick={handleNext}
            title="Next track"
            aria-label="Next track"
          >
            <SkipForward size={18} fill="currentColor" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="player-progress">
          <span className="player-time" aria-label="Current time">
            {formatTime(currentTime)}
          </span>
          <div className="player-bar-track">
            <input
              type="range"
              min="0"
              max={displayDuration || 100}
              step="0.05"
              value={currentTime}
              onChange={(e) => seek(Number(e.target.value))}
              className="player-range"
              style={{ '--pct': `${progressPct}%` }}
              aria-label="Seek"
            />
          </div>
          <span className="player-time" aria-label="Total duration">
            {formatTime(displayDuration)}
          </span>
        </div>
      </div>

      {/* ── Right: volume ───────────────────────────────────── */}
      <div className="player-right">
        <button
          className="player-icon-btn"
          onClick={() => setVolume(volume === 0 ? 0.7 : 0)}
          title={volume === 0 ? 'Unmute' : 'Mute'}
          aria-label={volume === 0 ? 'Unmute' : 'Mute'}
        >
          <VolumeIcon vol={volume} />
        </button>
        <div className="player-vol-track">
          <input
            type="range"
            min="0"
            max="1"
            step="0.02"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="player-range player-range--volume"
            style={{ '--pct': `${volume * 100}%` }}
            aria-label="Volume"
          />
        </div>
      </div>

    </footer>
  );
}
