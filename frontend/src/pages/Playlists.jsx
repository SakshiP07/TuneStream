import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Music, Play, Pause, ListMusic, ArrowLeft, X, Search } from 'lucide-react';
import api from '../api/client';
import { useAudio } from '../context/AudioContext';
import DropdownMenu from '../components/DropdownMenu';
import TableCover from '../components/TableCover';

const GRADIENTS = [
  'linear-gradient(135deg, #4F46E5 0%, #1E1B4B 100%)',
  'linear-gradient(135deg, #7C3AED 0%, #2E1065 100%)',
  'linear-gradient(135deg, #DB2777 0%, #500724 100%)',
  'linear-gradient(135deg, #2563EB 0%, #172554 100%)',
];

export default function Playlists() {
  const [searchParams, setSearchParams] = useSearchParams();
  const playlistId = searchParams.get('id');
  const { currentSong, isPlaying, playSong, togglePlay } = useAudio();

  const [playlists, setPlaylists] = useState([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [allSongs, setAllSongs] = useState([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [isAddMusicOpen, setIsAddMusicOpen] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchPlaylists = () => api.get('/playlists').then((r) => setPlaylists(r.data));
  const fetchPlaylistDetails = (id) => api.get(`/playlists/${id}`).then((r) => setSelectedPlaylist(r.data));
  const fetchAllSongs = () => api.get('/songs').then((r) => setAllSongs(r.data));

  useEffect(() => {
    fetchPlaylists().catch(console.error);
    fetchAllSongs().catch(console.error);
    if (playlistId) fetchPlaylistDetails(playlistId).catch(() => setSearchParams({}));
    else setSelectedPlaylist(null);
  }, [playlistId]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/playlists', { name, description });
      setName(''); setDescription(''); setIsCreateOpen(false);
      setSearchParams({ id: res.data.id });
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create playlist.');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setLoading(true);
    try {
      await api.put(`/playlists/${editTarget.id}`, { name, description });
      setIsEditOpen(false);
      fetchPlaylists();
      if (playlistId) fetchPlaylistDetails(playlistId);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update playlist.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this playlist?')) return;
    await api.delete(`/playlists/${id}`);
    if (playlistId === String(id)) setSearchParams({});
    fetchPlaylists();
  };

  const openEdit = (playlist, e) => {
    e?.stopPropagation();
    setEditTarget(playlist);
    setName(playlist.name);
    setDescription(playlist.description || '');
    setIsEditOpen(true);
  };

  const playlistMenu = (playlist) => [
    { label: 'Play All', onClick: (e) => { e.stopPropagation(); api.get(`/playlists/${playlist.id}`).then((r) => { if (r.data.songs.length) playSong(r.data.songs[0], r.data.songs); }); } },
    { label: 'Edit / Rename', onClick: (e) => openEdit(playlist, e) },
    { label: 'Add Songs', onClick: (e) => { e.stopPropagation(); setSearchParams({ id: playlist.id }); setTimeout(() => setIsAddMusicOpen(true), 300); } },
    { label: 'Delete', danger: true, onClick: (e) => { e.stopPropagation(); handleDelete(playlist.id); } },
  ];

  const formatDuration = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const gradient = (id) => ({ background: GRADIENTS[id % GRADIENTS.length] });

  if (selectedPlaylist) {
    const playing = selectedPlaylist.songs.some((s) => currentSong?.id === s.id) && isPlaying;
    const totalMins = Math.round(selectedPlaylist.songs.reduce((a, s) => a + (s.duration || 0), 0) / 60);

    return (
      <div className="main-content">
        <button type="button" className="playlist-back-btn" onClick={() => setSearchParams({})}>
          <ArrowLeft size={15} /> Back to Playlists
        </button>

        <div className="playlist-detail-header" style={gradient(selectedPlaylist.id)}>
          <div className="playlist-cover-art"><ListMusic size={52} color="rgba(255,255,255,0.85)" /></div>
          <div className="playlist-detail-info">
            <span className="playlist-tag">Playlist</span>
            <h1 className="playlist-name-title">{selectedPlaylist.name}</h1>
            {selectedPlaylist.description && <p className="playlist-description">{selectedPlaylist.description}</p>}
            <p className="playlist-song-count">
              {selectedPlaylist.songs.length} song{selectedPlaylist.songs.length !== 1 ? 's' : ''}
              {totalMins > 0 && ` · ${totalMins} min`}
            </p>
          </div>
        </div>

        <div className="playlist-toolbar">
          <div className="playlist-toolbar-actions">
            {selectedPlaylist.songs.length > 0 && (
              <button
                type="button"
                className="playlist-play-btn"
                onClick={() => playSong(selectedPlaylist.songs[0], selectedPlaylist.songs)}
                title={playing ? 'Pause' : 'Play all'}
              >
                {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
              </button>
            )}
            <button type="button" className="btn-ghost btn-sm" onClick={() => setIsAddMusicOpen(true)}>
              <Plus size={14} /> Add Music
            </button>
          </div>
          <button type="button" className="btn-ghost btn-sm playlist-delete-btn" onClick={() => handleDelete(selectedPlaylist.id)}>
            <Trash2 size={14} /> Delete
          </button>
        </div>

        {selectedPlaylist.songs.length > 0 ? (
          <div className="table-scroll-wrap">
            <table className="song-list-table">
              <thead>
                <tr>
                  <th style={{ width: 36 }}>#</th>
                  <th>Title</th>
                  <th>Genre</th>
                  <th>Duration</th>
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {selectedPlaylist.songs.map((song, i) => {
                  const isCurrent = currentSong?.id === song.id;
                  return (
                    <tr key={song.id} className={isCurrent ? 'playing' : ''} onClick={() => (isCurrent ? togglePlay() : playSong(song, selectedPlaylist.songs))}>
                      <td className="table-index">{isCurrent && isPlaying ? <span style={{ color: 'var(--accent)', fontSize: '0.8rem' }}>▶</span> : i + 1}</td>
                      <td>
                        <div className="table-text-col">
                          <span className="table-title" style={{ color: isCurrent ? 'var(--accent)' : undefined }}>{song.title}</span>
                          <span className="table-artist">{song.artist}</span>
                        </div>
                      </td>
                      <td className="muted">{song.genre}</td>
                      <td className="muted">{formatDuration(song.duration)}</td>
                      <td>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          title="Remove from playlist"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const res = await api.delete(`/playlists/${playlistId}/songs/${song.id}`);
                            setSelectedPlaylist(res.data);
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state card"><h4>This playlist is empty</h4><p>Add tracks using the toolbar above.</p></div>
        )}

        {isAddMusicOpen && (
          <div className="modal-overlay" onClick={() => { setIsAddMusicOpen(false); setModalSearch(''); }}>
            <div className="modal-content card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Add Music</h3>
                <button type="button" className="modal-close-btn" onClick={() => setIsAddMusicOpen(false)}><X size={20} /></button>
              </div>
              <div className="lib-search-bar" style={{ marginBottom: '1rem' }}>
                <Search size={15} color="var(--text-muted)" />
                <input className="search-input" placeholder="Search tracks..." value={modalSearch} onChange={(e) => setModalSearch(e.target.value)} />
              </div>
              <div className="modal-list">
                {allSongs.filter((s) => s.title.toLowerCase().includes(modalSearch.toLowerCase()) || s.artist.toLowerCase().includes(modalSearch.toLowerCase())).map((song) => {
                  const added = selectedPlaylist.songs.some((s) => s.id === song.id);
                  return (
                    <button key={song.id} type="button" className="modal-list-item" onClick={async () => {
                      if (added) {
                        const res = await api.delete(`/playlists/${playlistId}/songs/${song.id}`);
                        setSelectedPlaylist(res.data);
                      } else {
                        await api.post(`/playlists/${playlistId}/songs`, { song_id: song.id });
                        fetchPlaylistDetails(playlistId);
                      }
                    }}>
                      <Music size={14} /> {song.title} — {song.artist} {added ? '✓' : '+'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="main-content">
      <div className="page-header">
        <div className="page-title"><h2>My Playlists</h2><p>Manage and play your custom collections</p></div>
        <button type="button" className="btn-primary btn-sm" onClick={() => setIsCreateOpen(true)}><Plus size={14} /> Create Playlist</button>
      </div>

      {playlists.length > 0 ? (
        <div className="song-grid">
          {playlists.map((playlist) => (
            <div key={playlist.id} className="song-card" onClick={() => setSearchParams({ id: playlist.id })}>
              <div className="card-menu"><DropdownMenu items={playlistMenu(playlist)} /></div>
              <div className="card-image-container" style={gradient(playlist.id)}>
                <ListMusic size={40} color="rgba(255,255,255,0.85)" style={{ position: 'absolute', inset: 0, margin: 'auto' }} />
              </div>
              <div className="card-info">
                <h4 className="card-title">{playlist.name}</h4>
                <p className="card-artist">{playlist.description || 'No description'}</p>
                <span className="card-duration">{playlist.songs?.length ?? 0} songs</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state card"><ListMusic size={40} color="var(--accent)" /><h4>No playlists yet</h4><p>Create your first playlist to get started.</p></div>
      )}

      {(isCreateOpen || isEditOpen) && (
        <div className="modal-overlay" onClick={() => { setIsCreateOpen(false); setIsEditOpen(false); }}>
          <div className="modal-content card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header"><h3>{isEditOpen ? 'Edit Playlist' : 'Create Playlist'}</h3></div>
            {error && <div className="error-banner">{error}</div>}
            <form className="form-stack" onSubmit={isEditOpen ? handleEdit : handleCreate}>
              <div className="form-group"><label>Name *</label><input value={name} onChange={(e) => setName(e.target.value)} required /></div>
              <div className="form-group"><label>Description</label><input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
              <button type="submit" className="btn-primary" disabled={loading}>{loading ? 'Saving...' : isEditOpen ? 'Save Changes' : 'Create'}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
