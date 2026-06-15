import React, { useState } from 'react';
import { Play, Pause, ListPlus, Music } from 'lucide-react';
import { useAudio } from '../context/AudioContext';
import api, { mediaUrl } from '../api/client';

/* ── Cover art ───────────────────────────────────────────── */
const COVER_GRADS = [
  'linear-gradient(135deg,#FF6B35,#C42B2B)',
  'linear-gradient(135deg,#F7971E,#FFD200)',
  'linear-gradient(135deg,#8E2DE2,#4A00E0)',
  'linear-gradient(135deg,#43CEA2,#185A9D)',
  'linear-gradient(135deg,#DA22FF,#9733EE)',
  'linear-gradient(135deg,#2C3E50,#4CA1AF)',
  'linear-gradient(135deg,#EC6EAD,#3494E6)',
  'linear-gradient(135deg,#F7971E,#FF416C)',
  'linear-gradient(135deg,#00C9FF,#92FE9D)',
  'linear-gradient(135deg,#667EEA,#764BA2)',
];

function CoverArt({ song }) {
  const [err, setErr] = useState(false);
  const src = song.cover_image && !err ? mediaUrl(song.cover_image) : null;
  const grad = COVER_GRADS[(song.id || 0) % COVER_GRADS.length];
  return (
    <div className="ps-cover">
      {src ? (
        <img src={src} alt={song.title} onError={() => setErr(true)} />
      ) : (
        <div className="ps-cover-fallback" style={{ background: grad }}>
          <Music size={14} color="rgba(255,255,255,0.7)" />
        </div>
      )}
    </div>
  );
}

function fmt(s) {
  if (!s) return '--:--';
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

export default function PopularSongs({ songs, title = 'Popular Songs', showCount = 15 }) {
  const { currentSong, isPlaying, playSong, togglePlay } = useAudio();
  const [playlists,  setPlaylists]  = useState([]);
  const [pickerSong, setPickerSong] = useState(null);

  const display = songs.slice(0, showCount);

  const handlePlay = (song, e) => {
    e?.stopPropagation();
    if (currentSong?.id === song.id) togglePlay();
    else playSong(song, display);
  };

  const addToPlaylist = async (plId) => {
    if (!pickerSong) return;
    try { await api.post(`/playlists/${plId}/songs`, { song_id: pickerSong.id }); }
    catch (err) { alert(err.response?.data?.detail || 'Could not add song.'); }
    setPickerSong(null);
  };

  if (!display.length) return null;

  return (
    <>
      <section className="ps-section">
        <div className="section-header">
          <h3>{title}</h3>
          <span className="ps-count">{songs.length} tracks</span>
        </div>

        <div className="ps-table">
          {/*
            Column layout (matches grid-template-columns in CSS):
            [#] [cover] [title 55%] [genre 15%] [time 10%] [play 90px]
          */}
          <div className="ps-header" role="row">
            <span aria-label="Rank">#</span>
            <span />
            <span>Title</span>
            <span className="ps-col-genre">Genre</span>
            <span className="ps-col-dur">Time</span>
            <span className="ps-col-play">Play</span>
          </div>

          <div className="ps-body">
            {display.map((song, i) => {
              const active  = currentSong?.id === song.id;
              const playing = active && isPlaying;

              return (
                <div
                  key={song.id}
                  className={`ps-row${active ? ' ps-row--active' : ''}`}
                  onClick={(e) => handlePlay(song, e)}
                  role="row"
                >
                  {/* Rank / playing indicator */}
                  <span className="ps-col-num ps-row-num">
                    {playing
                      ? <span className="ps-now-playing">▶</span>
                      : i + 1}
                  </span>

                  {/* Cover art */}
                  <CoverArt song={song} />

                  {/* Title + artist — 55% of free space */}
                  <div className="ps-info">
                    <span className={`ps-title${active ? ' ps-title--active' : ''}`}>
                      {song.title}
                    </span>
                    <span className="ps-artist">{song.artist}</span>
                  </div>

                  {/* Genre — 15% */}
                  <span className="ps-col-genre ps-genre">{song.genre}</span>

                  {/* Duration — 10% */}
                  <span className="ps-col-dur ps-dur">{fmt(song.duration)}</span>

                  {/* Play — dedicated 90px column, centred */}
                  <div className="ps-col-play ps-play-cell" onClick={e => e.stopPropagation()}>
                    <button
                      className={`ps-play-btn${playing ? ' ps-play-btn--playing' : ''}`}
                      onClick={(e) => handlePlay(song, e)}
                      title={playing ? 'Pause' : 'Play'}
                      aria-label={playing ? `Pause ${song.title}` : `Play ${song.title}`}
                    >
                      {playing
                        ? <Pause size={14} fill="currentColor" />
                        : <Play  size={14} fill="currentColor" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Add to playlist modal */}
      {pickerSong && (
        <div className="modal-overlay" onClick={() => setPickerSong(null)}>
          <div className="modal-content card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add to Playlist</h3>
              <button type="button" className="modal-close-btn" onClick={() => setPickerSong(null)}>✕</button>
            </div>
            <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
              Adding: <strong>{pickerSong.title}</strong>
            </p>
            <div className="modal-list">
              {playlists.map(p => (
                <button key={p.id} type="button" className="modal-list-item" onClick={() => addToPlaylist(p.id)}>
                  <ListPlus size={13} /> {p.name}
                </button>
              ))}
              {playlists.length === 0 && (
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '0.85rem 0' }}>
                  No playlists yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
