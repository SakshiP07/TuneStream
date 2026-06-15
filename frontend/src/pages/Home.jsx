import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, Sparkles, History, ListMusic } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import SongCard from '../components/SongCard';
import PopularSongs from '../components/PopularSongs';

export default function Home() {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState('all');
  const [searchResults, setSearchResults] = useState([]);
  const [allSongs, setAllSongs] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);

  const displayName = user?.full_name || user?.username || 'there';

  useEffect(() => {
    const load = async () => {
      try {
        const [songsRes, recentRes, playlistRes, recRes] = await Promise.all([
          api.get('/songs'),
          api.get('/songs/recently-played'),
          api.get('/playlists'),
          api.get('/recommendations/genre').catch(() => ({ data: [] })),
        ]);
        setAllSongs(songsRes.data);
        setRecentlyPlayed(recentRes.data);
        setPlaylists(playlistRes.data.slice(0, 6));
        setRecommended(recRes.data);
      } catch (err) {
        console.error('Home load error:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const type = searchFilter !== 'all' ? `&type=${searchFilter}` : '';
        const res = await api.get(`/search?q=${encodeURIComponent(searchQuery)}${type}`);
        setSearchResults(res.data);
      } catch (err) {
        console.error('Search error:', err);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, searchFilter]);

  const isSearching = searchQuery.trim().length > 0;
  const filteredLocal = (() => {
    if (searchFilter === 'all') return allSongs;
    const q = searchQuery.toLowerCase();
    return allSongs.filter((s) => {
      if (searchFilter === 'title') return s.title.toLowerCase().includes(q || '');
      if (searchFilter === 'artist') return s.artist.toLowerCase().includes(q || '');
      if (searchFilter === 'genre') return s.genre.toLowerCase().includes(q || '');
      return true;
    });
  })();

  const displaySongs = isSearching ? searchResults : filteredLocal;
  const allIds = new Set(allSongs.map((s) => s.id));
  const recFiltered = recommended.filter((s) => !allIds.has(s.id));

  return (
    <div className="main-content">
      <header className="hero-banner">
        <span className="eyebrow">Welcome back</span>
        <h1>Hello, {displayName}!</h1>
        <p>Stream popular tracks, discover your favourites, and revisit your listening history.</p>
      </header>

      <div className="home-search-row">
        <div className="home-search-container">
          <Search size={15} color="var(--text-muted)" />
          <input
            className="search-input"
            placeholder="Search by title, artist, or genre..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: '0 0.25rem', flexShrink: 0, display: 'flex' }} onClick={() => setSearchQuery('')} title="Clear">✕</button>
          )}
        </div>
        <div className="search-filter-tabs">
          {['all', 'title', 'artist', 'genre'].map((f) => (
            <button key={f} type="button" className={`filter-tab ${searchFilter === f ? 'active' : ''}`} onClick={() => setSearchFilter(f)}>{f}</button>
          ))}
        </div>
      </div>

      {!isSearching && playlists.length > 0 && (
        <section>
          <div className="section-header">
            <h3><ListMusic size={16} /> Quick Access</h3>
            <Link to="/playlists" className="section-link">View all →</Link>
          </div>
          <div className="quick-playlists">
            {playlists.map((p) => (
              <Link key={p.id} to={`/playlists?id=${p.id}`} className="quick-playlist-chip">{p.name}</Link>
            ))}
          </div>
        </section>
      )}

      {!loading && (displaySongs.length > 0 ? (
        <PopularSongs songs={displaySongs} title={isSearching ? 'Search Results' : 'Popular Songs'} showCount={displaySongs.length} />
      ) : (
        <div className="empty-state card">
          {isSearching ? (
            <>
              <h4>No matching tracks</h4>
              <p>Try a different keyword or filter.</p>
            </>
          ) : (
            <>
              <h4>No songs in library yet</h4>
              <p>Upload your first track from the Songs Library page.</p>
              <Link to="/songs" className="btn-primary btn-sm" style={{ marginTop: '1rem', textDecoration: 'none' }}>Go to Songs Library →</Link>
            </>
          )}
        </div>
      ))}

      {!loading && !isSearching && recFiltered.length > 0 && (
        <section>
          <div className="section-header">
            <h3><Sparkles size={16} /> Recommended For You</h3>
          </div>
          <div className="song-grid">
            {recFiltered.slice(0, 6).map((song) => (
              <SongCard key={song.id} song={song} queue={recFiltered} />
            ))}
          </div>
        </section>
      )}

      {!loading && !isSearching && recentlyPlayed.length > 0 && (
        <section>
          <div className="section-header">
            <h3><History size={16} /> Recently Played</h3>
          </div>
          <div className="song-grid">
            {recentlyPlayed.slice(0, 8).map((song) => (
              <SongCard key={song.id} song={song} queue={recentlyPlayed} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
