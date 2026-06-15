import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Music, FolderPlus, X, Play, Pause, Search } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAudio } from '../context/AudioContext';
import SongCard from '../components/SongCard';
import PopularSongs from '../components/PopularSongs';
import TableCover from '../components/TableCover';

export default function Songs() {
  const { user } = useAuth();
  const { currentSong, isPlaying, playSong, togglePlay } = useAudio();
  const [songs, setSongs] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [search, setSearch] = useState('');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isPlaylistSelectOpen, setIsPlaylistSelectOpen] = useState(false);
  const [selectedSong, setSelectedSong] = useState(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState('');
  const [album, setAlbum] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('popular');

  const fetchData = async () => {
    const [songsRes, playlistsRes] = await Promise.all([api.get('/songs'), api.get('/playlists')]);
    setSongs(songsRes.data);
    setPlaylists(playlistsRes.data);
  };

  useEffect(() => { fetchData().catch(console.error); }, []);

  const filtered = songs.filter((s) => {
    const q = search.toLowerCase();
    return !q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q) || s.genre.toLowerCase().includes(q);
  });

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setSelectedFile(file);
    const audio = new Audio();
    audio.src = URL.createObjectURL(file);
    audio.addEventListener('loadedmetadata', () => setDuration(Math.round(audio.duration)));
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) { setError('Please select an MP3 file.'); return; }
    setLoading(true);
    setError('');
    const formData = new FormData();
    formData.append('title', title);
    formData.append('artist', artist);
    formData.append('genre', genre);
    if (album) formData.append('album', album);
    formData.append('duration', duration);
    formData.append('file', selectedFile);
    if (coverFile) formData.append('cover', coverFile);
    try {
      await api.post('/songs/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      setIsUploadOpen(false);
      setTitle(''); setArtist(''); setGenre(''); setAlbum('');
      setSelectedFile(null); setCoverFile(null); setDuration(0);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || 'Upload failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (songId, e) => {
    e?.stopPropagation();
    if (!window.confirm('Delete this song permanently?')) return;
    try {
      await api.delete(`/songs/${songId}`);
      fetchData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to delete song.');
    }
  };

  const addToPlaylist = async (playlistId) => {
    if (!selectedSong) return;
    await api.post(`/playlists/${playlistId}/songs`, { song_id: selectedSong.id });
    setIsPlaylistSelectOpen(false);
    setSelectedSong(null);
  };

  const formatDuration = (secs) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handlePlayRow = (song) => {
    if (currentSong?.id === song.id) togglePlay();
    else playSong(song, filtered);
  };

  return (
    <div className="main-content">
      <div className="page-header">
        <div className="page-title">
          <h2>Songs Library</h2>
          <p>Browse, upload, and manage your entire music collection</p>
        </div>
        <div className="page-actions">
          <button type="button" className={`btn-neutral btn-sm ${viewMode === 'popular' ? 'active' : ''}`} onClick={() => setViewMode('popular')}>Popular</button>
          <button type="button" className={`btn-neutral btn-sm ${viewMode === 'grid' ? 'active' : ''}`} onClick={() => setViewMode('grid')}>Grid</button>
          <button type="button" className={`btn-neutral btn-sm ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>List</button>
          <button type="button" className="btn-primary btn-sm" onClick={() => setIsUploadOpen(true)}>
            <Plus size={14} /> Upload Track
          </button>
        </div>
      </div>

      <div className="lib-search-bar">
        <Search size={15} color="var(--text-muted)" />
        <input className="search-input" placeholder="Search by title, artist or genre…" value={search} onChange={(e) => setSearch(e.target.value)} />
        {search && (
          <button type="button" className="icon-btn" style={{ padding: '0.2rem', flexShrink: 0 }} onClick={() => setSearch('')} title="Clear search">✕</button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state card">
          <Music size={40} color="var(--accent)" />
          <h4>No songs found</h4>
          <p>Upload your first MP3 or adjust your search.</p>
        </div>
      ) : viewMode === 'popular' ? (
        <PopularSongs songs={filtered} title="All Songs" showCount={filtered.length} />
      ) : viewMode === 'grid' ? (
        <div className="song-grid">
          {filtered.map((song) => (
            <SongCard key={song.id} song={song} queue={filtered} onDeleted={() => fetchData()} />
          ))}
        </div>
      ) : (
        <div className="table-scroll-wrap">
          <table className="song-list-table">
            <thead>
              <tr>
                <th className="table-index">#</th>
                <th>Title</th>
                <th>Album</th>
                <th>Genre</th>
                <th>Duration</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((song, i) => {
                const isCurrent = currentSong?.id === song.id;
                return (
                  <tr key={song.id} className={isCurrent ? 'playing' : ''} onClick={() => handlePlayRow(song)}>
                    <td className="table-index">{isCurrent && isPlaying ? '▶' : i + 1}</td>
                    <td>
                      <div className="table-title-col">
                        <TableCover song={song} />
                        <div className="table-text-col">
                          <span className="table-title" style={{ color: isCurrent ? 'var(--accent)' : undefined }}>{song.title}</span>
                          <span className="table-artist">{song.artist}</span>
                        </div>
                      </div>
                    </td>
                    <td className="muted">{song.album || '—'}</td>
                    <td className="muted">{song.genre}</td>
                    <td className="muted" style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDuration(song.duration)}</td>
                    <td>
                      <div className="action-buttons">
                        <button type="button" className="icon-btn" title={isCurrent && isPlaying ? 'Pause' : 'Play'} onClick={(e) => { e.stopPropagation(); handlePlayRow(song); }}>
                          {isCurrent && isPlaying ? <Pause size={17} /> : <Play size={17} />}
                        </button>
                        <button type="button" className="icon-btn" title="Add to Playlist" onClick={(e) => { e.stopPropagation(); setSelectedSong(song); setIsPlaylistSelectOpen(true); }}>
                          <FolderPlus size={17} />
                        </button>
                        {user && song.uploaded_by === user.id && (
                          <button type="button" className="icon-btn" style={{ color: 'var(--danger)' }} onClick={(e) => handleDelete(song.id, e)}>
                            <Trash2 size={17} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {isUploadOpen && (
        <div className="modal-overlay" onClick={() => setIsUploadOpen(false)}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Upload New Track</h3>
              <button type="button" className="modal-close-btn" onClick={() => setIsUploadOpen(false)}><X size={20} /></button>
            </div>
            {error && <div className="error-banner">{error}</div>}
            <form className="form-stack" onSubmit={handleUpload}>
              <div className="form-group"><label>Title *</label><input value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
              <div className="form-group"><label>Artist *</label><input value={artist} onChange={(e) => setArtist(e.target.value)} required /></div>
              <div className="form-group"><label>Genre *</label><input value={genre} onChange={(e) => setGenre(e.target.value)} required /></div>
              <div className="form-group"><label>Album</label><input value={album} onChange={(e) => setAlbum(e.target.value)} /></div>
              <div className="form-group">
                <label>MP3 File *</label>
                <input type="file" accept=".mp3" onChange={handleFileChange} required />
                {duration > 0 && <span className="text-secondary" style={{ fontSize: '0.8rem' }}>Duration: {formatDuration(duration)}</span>}
              </div>
              <div className="form-group">
                <label>Cover Image (optional)</label>
                <input type="file" accept="image/*" onChange={(e) => setCoverFile(e.target.files[0] || null)} />
              </div>
              <button type="submit" className="btn-primary" disabled={loading}>{loading ? 'Uploading...' : 'Upload Song'}</button>
            </form>
          </div>
        </div>
      )}

      {isPlaylistSelectOpen && (
        <div className="modal-overlay" onClick={() => setIsPlaylistSelectOpen(false)}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header"><h3>Select Playlist</h3></div>
            <div className="modal-list">
              {playlists.map((p) => (
                <button key={p.id} type="button" className="modal-list-item" onClick={() => addToPlaylist(p.id)}>{p.name}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
