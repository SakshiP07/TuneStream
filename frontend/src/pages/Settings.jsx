import React, { useState, useEffect } from 'react';
import { LogOut, KeyRound, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api, { mediaUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import EditProfileModal from '../components/EditProfileModal';
import ChangePasswordModal from '../components/ChangePasswordModal';

export default function Settings() {
  const navigate = useNavigate();
  const { user, logout, refreshUser } = useAuth();
  const [stats, setStats] = useState(null);
  const [showEdit, setShowEdit] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    refreshUser();
    api.get('/auth/stats').then((res) => setStats(res.data)).catch(console.error);
  }, [refreshUser]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const displayName = user?.full_name || user?.username || 'User';

  return (
    <div className="main-content profile-page">
      <div className="profile-shell card">
        <header className="profile-header">
          <div className="profile-header-left">
            <div className="avatar-preview xl">
              {user?.profile_picture ? (
                <img src={mediaUrl(user.profile_picture)} alt={displayName} />
              ) : (
                <span>{user?.username?.[0]?.toUpperCase() || 'U'}</span>
              )}
            </div>
            <div className="profile-header-text">
              <h1>{user?.username || '...'}</h1>
              <p className="text-secondary">{user?.email}</p>
            </div>
          </div>
          <button type="button" className="btn-primary profile-edit-btn" onClick={() => setShowEdit(true)}>
            <Pencil size={16} />
            Edit Profile
          </button>
        </header>

        <div className="profile-body">
          <section className="profile-block">
            <h2 className="section-label">Personal Information</h2>
            <div className="info-grid">
              <div className="info-item">
                <span className="info-label">Username</span>
                <span className="info-value">{user?.username || '—'}</span>
              </div>
              <div className="info-item">
                <span className="info-label">Full Name</span>
                <span className="info-value">{user?.full_name || '—'}</span>
              </div>
              <div className="info-item">
                <span className="info-label">Email Address</span>
                <span className="info-value">{user?.email || '—'}</span>
              </div>
              <div className="info-item full-width">
                <span className="info-label">Bio</span>
                <span className="info-value">{user?.bio || '—'}</span>
              </div>
            </div>
          </section>

          <section className="profile-block">
            <h2 className="section-label">Account Statistics</h2>
            <div className="stats-grid">
              <div className="stat-card">
                <span className="stat-value">{stats?.playlists_created ?? '—'}</span>
                <span className="stat-label">Playlists Created</span>
              </div>
              <div className="stat-card">
                <span className="stat-value">{stats?.songs_uploaded ?? '—'}</span>
                <span className="stat-label">Songs Uploaded</span>
              </div>
              <div className="stat-card">
                <span className="stat-value">{stats?.recently_played ?? '—'}</span>
                <span className="stat-label">Recently Played</span>
              </div>
            </div>
          </section>

          <section className="profile-block">
            <h2 className="section-label">Security</h2>
            <div className="security-actions">
              <button type="button" className="btn-ghost btn-sm" onClick={() => setShowPassword(true)}>
                <KeyRound size={16} />
                Change Password
              </button>
              <button type="button" className="btn-danger btn-sm" onClick={handleLogout}>
                <LogOut size={16} />
                Logout
              </button>
            </div>
          </section>
        </div>
      </div>

      {showEdit && <EditProfileModal onClose={() => setShowEdit(false)} />}
      {showPassword && <ChangePasswordModal onClose={() => setShowPassword(false)} />}
    </div>
  );
}
