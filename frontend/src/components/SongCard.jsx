import React, { useState, useEffect } from 'react';
import { Play, Pause, Music, Heart, Share2, Trash2, ListPlus } from 'lucide-react';
import { useAudio } from '../context/AudioContext';
import { useAuth } from '../context/AuthContext';
import DropdownMenu from './DropdownMenu';
import api, { mediaUrl } from '../api/client';

const GRADIENTS = [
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

function fmtDuration(secs) {
  if (!secs) return '';
  return `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;
}

export default function SongCard({ song, queue = [], onDeleted }) {
  const { user } = useAuth();
  const { currentSong, isPlaying, playSong, togglePlay } = useAudio();
  const [playlists, setPlaylists] = useState([]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [imgError, setImgError] = useState(false);

  const isCurrent = currentSong?.id === song.id;
  const canDelete = user && song.uploaded_by != null && song.uploaded_by === user.id;
  const coverSrc = song.cover_image && !imgError ? mediaUrl(song.cover_image) : null;
  const gradient = GRADIENTS[(song.id || 0) % GRADIENTS.length];

  useEffect(() => {
    api.get('/favorites').then((res) => {
      setIsFavorite(res.data.some((s) => s.id === song.id));
    }).catch(() => {});
  }, [song.id]);

  const loadPlaylists = async () => {
    const res = await api.get('/playlists');
    setPlaylists(res.data);
    setShowPlaylistPicker(true);
  };

  const handlePlay = (e) => {
    e?.stopPropagation();
    if (isCurrent) togglePlay();
    else playSong(song, queue.length ? queue : [song]);
  };

  const handleFavorite = async () => {
    try {
      if (isFavorite) {
        await api.delete(`/favorites/${song.id}`);
        setIsFavorite(false);
      } else {
        await api.post(`/favorites/${song.id}`);
        setIsFavorite(true);
      }
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to update favorite.');
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(`${window.location.origin}/songs?song=${song.id}`).then(() => alert('Link copied!'));
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${song.title}"?`)) return;
    try {
      await api.delete(`/songs/${song.id}`);
      onDeleted?.(song.id);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to delete song.');
    }
  };

  const addToPlaylist = async (playlistId) => {
    try {
      await api.post(`/playlists/${playlistId}/songs`, { song_id: song.id });
      setShowPlaylistPicker(false);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to add to playlist.');
    }
  };

  const menuItems = [
    { label: 'Play', onClick: handlePlay },
    { label: 'Add To Playlist', icon: <ListPlus size={14} />, onClick: loadPlaylists },
    { label: isFavorite ? 'Unfavorite' : 'Favorite', icon: <Heart size={14} />, onClick: handleFavorite },
    { label: 'Share', icon: <Share2 size={14} />, onClick: handleShare },
  ];
  if (canDelete) menuItems.push({ label: 'Delete', icon: <Trash2 size={14} />, onClick: handleDelete, danger: true });

  return (
    <>
      <div className="song-card" onClick={handlePlay}>
        <div className="card-menu">
          <DropdownMenu items={menuItems} />
        </div>
        <div className="card-image-container">
          {coverSrc ? (
            <img src={coverSrc} alt={`${song.title} cover`} className="card-cover-img" onError={() => setImgError(true)} />
          ) : (
            <div className="card-image-placeholder" style={{ background: gradient, position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Music size={36} strokeWidth={1.5} color="rgba(255,255,255,0.7)" />
            </div>
          )}
          <button type="button" className="card-play-btn" onClick={handlePlay}>
            {isCurrent && isPlaying ? <Pause fill="#111" size={18} /> : <Play fill="#111" size={18} />}
          </button>
        </div>
        <div className="card-info">
          <h4 className={`card-title ${isCurrent ? 'active' : ''}`}>{song.title}</h4>
          <p className="card-artist">{song.artist}</p>
          {song.duration > 0 && <span className="card-duration">{fmtDuration(song.duration)}</span>}
        </div>
      </div>

      {showPlaylistPicker && (
        <div className="modal-overlay" onClick={() => setShowPlaylistPicker(false)}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add to Playlist</h3>
              <button type="button" className="modal-close-btn" onClick={() => setShowPlaylistPicker(false)}>✕</button>
            </div>
            <div className="modal-list">
              {playlists.map((p) => (
                <button key={p.id} type="button" className="modal-list-item" onClick={() => addToPlaylist(p.id)}>{p.name}</button>
              ))}
              {playlists.length === 0 && <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '0.85rem 0' }}>No playlists yet.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
