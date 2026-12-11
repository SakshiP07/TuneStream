import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import api, { resolvePlayUrl, streamUrl } from '../api/client';

const AudioContext = createContext();
export const useAudio = () => useContext(AudioContext);

export const AudioProvider = ({ children }) => {
  const [currentSong, setCurrentSong] = useState(null);
  const [isPlaying,   setIsPlaying]   = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration,    setDuration]    = useState(0);
  const [volume,      setVolume]      = useState(0.7);
  const [queue,       setQueue]       = useState([]);
  const [queueIndex,  setQueueIndex]  = useState(-1);
  const [isLooping,   setIsLooping]   = useState(false);

  // Refs so event handlers always read fresh values without re-binding
  const audioRef     = useRef(null);
  const queueRef     = useRef([]);
  const queueIdxRef  = useRef(-1);
  const isLoopingRef = useRef(false);
  const isPlayingRef = useRef(false);

  // Keep refs in sync with state
  useEffect(() => { queueRef.current     = queue;     }, [queue]);
  useEffect(() => { queueIdxRef.current  = queueIndex; }, [queueIndex]);
  useEffect(() => { isLoopingRef.current = isLooping;  }, [isLooping]);
  useEffect(() => { isPlayingRef.current = isPlaying;  }, [isPlaying]);

  // ── Bootstrap a single Audio element once on mount ───────
  useEffect(() => {
    const audio = new Audio();
    audio.volume = 0.7;
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onPlay        = () => setIsPlaying(true);
    const onPause       = () => setIsPlaying(false);
    const onTimeUpdate  = () => setCurrentTime(audio.currentTime);
    const onLoadedMeta  = () => {
      if (audio.duration && isFinite(audio.duration)) setDuration(audio.duration);
    };
    const onDurationChange = () => {
      if (audio.duration && isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
    };
    const onEnded = () => {
      if (isLoopingRef.current) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
      const q   = queueRef.current;
      const idx = queueIdxRef.current;
      if (!q.length) return;
      const nextIdx = (idx + 1) % q.length;
      queueIdxRef.current = nextIdx;
      setQueueIndex(nextIdx);
      _playSongDirect(q[nextIdx]);
    };
    const onError = () => setIsPlaying(false);

    audio.addEventListener('play',           onPlay);
    audio.addEventListener('pause',          onPause);
    audio.addEventListener('timeupdate',     onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('ended',          onEnded);
    audio.addEventListener('error',          onError);

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('play',           onPlay);
      audio.removeEventListener('pause',          onPause);
      audio.removeEventListener('timeupdate',     onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('ended',          onEnded);
      audio.removeEventListener('error',          onError);
    };
  }, []); // mount once — never re-run

  // Keep volume in sync
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  // ── Internal: load + play a song directly ────────────────
  const _playSongDirect = async (song) => {
    if (!song || !audioRef.current) return;
    try {
      setCurrentSong(song);
      setCurrentTime(0);
      setDuration(0);

      let playUrl = streamUrl(song.id);
      try {
        const playRes = await api.get(`/songs/${song.id}/play-url`);
        playUrl = resolvePlayUrl(playRes.data?.url, song.id);
      } catch (playErr) {
        if (playErr.response?.status === 404) {
          console.error('Playback error: audio file is unavailable.');
          setIsPlaying(false);
          return;
        }
      }
      audioRef.current.src = playUrl;
      audioRef.current.load();
      await audioRef.current.play();
      setIsPlaying(true);

      api.post(`/songs/${song.id}/play`).catch(() => {});
    } catch (err) {
      if (err.name !== 'NotAllowedError' && err.name !== 'AbortError') {
        console.error('Playback error:', err.message);
      }
      setIsPlaying(false);
    }
  };

  // ── Public API ────────────────────────────────────────────
  const playSong = async (song, newQueue = []) => {
    if (!song) return;

    let resolvedQueue = queueRef.current;
    let resolvedIndex = 0;

    if (newQueue.length > 0) {
      resolvedQueue = newQueue;
      resolvedIndex = Math.max(0, newQueue.findIndex(s => s.id === song.id));
      setQueue(newQueue);
      queueRef.current = newQueue;
    } else if (!resolvedQueue.some(s => s.id === song.id)) {
      resolvedQueue = [...resolvedQueue, song];
      setQueue(resolvedQueue);
      queueRef.current = resolvedQueue;
      resolvedIndex = resolvedQueue.length - 1;
    } else {
      resolvedIndex = resolvedQueue.findIndex(s => s.id === song.id);
    }

    setQueueIndex(resolvedIndex);
    queueIdxRef.current = resolvedIndex;
    await _playSongDirect(song);
  };

  const togglePlay = () => {
    if (!currentSong || !audioRef.current) return;
    if (isPlayingRef.current) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch(err => {
        if (err.name !== 'AbortError') console.error('Resume error:', err.message);
      });
    }
  };

  const handleNext = useCallback(() => {
    const q   = queueRef.current;
    const idx = queueIdxRef.current;
    if (!q.length) return;
    const nextIdx = (idx + 1) % q.length;
    queueIdxRef.current = nextIdx;
    setQueueIndex(nextIdx);
    playSong(q[nextIdx], q);
  }, []);

  const handlePrev = useCallback(() => {
    const q   = queueRef.current;
    const idx = queueIdxRef.current;
    if (!q.length) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const prevIdx = (idx - 1 + q.length) % q.length;
    queueIdxRef.current = prevIdx;
    setQueueIndex(prevIdx);
    playSong(q[prevIdx], q);
  }, []);

  const seek = useCallback((seconds) => {
    if (!audioRef.current) return;
    const clamped = Math.max(0, Math.min(seconds, audioRef.current.duration || 0));
    audioRef.current.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  return (
    <AudioContext.Provider value={{
      currentSong, isPlaying, currentTime, duration,
      volume, setVolume,
      isLooping, setIsLooping,
      playSong, togglePlay,
      handleNext, handlePrev,
      seek, queue,
    }}>
      {children}
    </AudioContext.Provider>
  );
};
