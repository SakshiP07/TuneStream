import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Home, Music, ListMusic, PlusCircle, MoreVertical, Sun, Moon, LogOut, Settings } from 'lucide-react';
import api, { mediaUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [playlists, setPlaylists] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    api.get('/playlists').then((res) => setPlaylists(res.data)).catch(() => {});
  }, [location.pathname]);

  useEffect(() => {
    const handleClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    if (menuOpen) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">
          <Music size={18} color="#fff" />
        </div>
        <span>TuneStream</span>
      </div>

      <nav className="sidebar-nav">
        <NavLink to="/" end className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
          <Home size={19} /><span>Home</span>
        </NavLink>
        <NavLink to="/songs" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
          <Music size={19} /><span>Songs Library</span>
        </NavLink>
        <NavLink to="/playlists" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
          <ListMusic size={19} /><span>Playlists</span>
        </NavLink>
      </nav>

      <div className="sidebar-divider" />

      <div className="sidebar-playlists">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 0.85rem', marginBottom: '0.35rem' }}>
          <span className="sidebar-section-label" style={{ margin: 0 }}>My Playlists</span>
          <PlusCircle size={15} style={{ cursor: 'pointer', color: 'var(--text-muted)', flexShrink: 0 }} onClick={() => navigate('/playlists')} />
        </div>
        {playlists.map((p) => (
          <NavLink key={p.id} to={`/playlists?id=${p.id}`} className={`playlist-link ${location.search === `?id=${p.id}` ? 'active' : ''}`}>
            {p.name}
          </NavLink>
        ))}
        {playlists.length === 0 && (
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', padding: '0 0.85rem' }}>No playlists yet.</p>
        )}
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-account-row">
          <div className="user-profile" onClick={() => navigate('/settings')}>
            <div className="user-avatar">
              {user?.profile_picture ? (
                <img src={mediaUrl(user.profile_picture)} alt="" />
              ) : (
                user?.username?.[0]?.toUpperCase() || 'U'
              )}
            </div>
            <span className="user-name">{user?.username || 'Profile'}</span>
          </div>
          <div className="account-menu-wrap" ref={menuRef}>
            <button type="button" className="account-menu-trigger" onClick={() => setMenuOpen((o) => !o)} title="Account options" aria-label="Account options">
              <MoreVertical size={16} />
            </button>
            {menuOpen && (
              <div className="account-dropdown">
                <button type="button" className="account-dropdown-item" onClick={() => { setMenuOpen(false); navigate('/settings'); }}>
                  <Settings size={15} /> Profile
                </button>
                <button type="button" className="account-dropdown-item" onClick={() => { toggleTheme(); setMenuOpen(false); }}>
                  {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                  {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                </button>
                <div className="account-dropdown-divider" />
                <button type="button" className="account-dropdown-item danger" onClick={handleLogout}>
                  <LogOut size={15} /> Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
