import React, { useState, useEffect } from 'react';
import {
  Upload, RefreshCw, Trash2, Music, CheckCircle,
  AlertCircle, FileAudio, X, Plus
} from 'lucide-react';
import api, { mediaUrl } from '../api/client';

/* ── helpers ─────────────────────────────────────────────── */
function fmt(s) {
  if (!s) return '—';
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function Badge({ type, children }) {
  const colours = {
    ok:       { bg: 'rgba(52,211,153,0.12)', color: '#34D399', border: 'rgba(52,211,153,0.3)' },
    warning:  { bg: 'rgba(251,191,36,0.12)', color: '#FCD34D', border: 'rgba(251,191,36,0.3)' },
    error:    { bg: 'rgba(248,113,113,0.12)', color: '#F87171', border: 'rgba(248,113,113,0.3)' },
    info:     { bg: 'rgba(139,92,246,0.12)', color: '#A78BFA', border: 'rgba(139,92,246,0.3)' },
  };
  const c = colours[type] || colours.info;
  return (
    <span style={{
      background: c.bg, color: c.color, border: `1px solid ${c.border}`,
      borderRadius: 4, padding: '2px 7px', fontSize: '0.71rem', fontWeight: 600,
      display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap',
    }}>{children}</span>
  );
}

/* ── main component ──────────────────────────────────────── */
export default function AdminImport() {
  const [report,      setReport]      = useState(null);
  const [importing,   setImporting]   = useState(false);
  const [importResult,setImportResult]= useState(null);
  const [uploadOpen,  setUploadOpen]  = useState(false);
  const [deleting,    setDeleting]    = useState(null);
  const [msg,         setMsg]         = useState('');
  const [loading,     setLoading]     = useState(true);

  // Upload form state
  const [upFile,   setUpFile]   = useState(null);
  const [upCover,  setUpCover]  = useState(null);
  const [upTitle,  setUpTitle]  = useState('');
  const [upArtist, setUpArtist] = useState('');
  const [upGenre,  setUpGenre]  = useState('');
  const [upAlbum,  setUpAlbum]  = useState('');
  const [upLoading,setUpLoading]= useState(false);
  const [upError,  setUpError]  = useState('');

  const loadReport = async () => {
    setLoading(true);
    try {
      const r = await api.get('/admin/import-report');
      setReport(r.data);
    } catch (e) {
      setMsg('Failed to load report — ' + (e.response?.data?.detail || e.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadReport(); }, []);

  const runBulkImport = async () => {
    setImporting(true); setImportResult(null); setMsg('');
    try {
      const r = await api.post('/admin/bulk-import');
      setImportResult(r.data);
      await loadReport();
    } catch (e) {
      setMsg('Bulk import failed: ' + (e.response?.data?.detail || e.message));
    } finally {
      setImporting(false);
    }
  };

  const deleteSong = async (id, title) => {
    if (!window.confirm(`Delete "${title}"? This removes the DB record only (file stays on disk).`)) return;
    setDeleting(id);
    try {
      await api.delete(`/admin/songs/${id}`);
      setMsg(`Deleted: ${title}`);
      await loadReport();
    } catch (e) {
      setMsg('Delete failed: ' + (e.response?.data?.detail || e.message));
    } finally {
      setDeleting(null);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!upFile) { setUpError('Please select an MP3 file.'); return; }
    setUpLoading(true); setUpError('');
    const fd = new FormData();
    fd.append('file', upFile);
    if (upCover)  fd.append('cover',  upCover);
    if (upTitle)  fd.append('title',  upTitle);
    if (upArtist) fd.append('artist', upArtist);
    if (upGenre)  fd.append('genre',  upGenre);
    if (upAlbum)  fd.append('album',  upAlbum);
    try {
      await api.post('/admin/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setUploadOpen(false);
      setUpFile(null); setUpCover(null);
      setUpTitle(''); setUpArtist(''); setUpGenre(''); setUpAlbum('');
      setMsg('Song uploaded successfully.');
      await loadReport();
    } catch (e) {
      setUpError(e.response?.data?.detail || 'Upload failed.');
    } finally {
      setUpLoading(false);
    }
  };

  const summary = report?.summary;

  return (
    <div className="main-content">
      {/* Header */}
      <div className="page-header">
        <div className="page-title">
          <h2>Song Import Manager</h2>
          <p>Import, manage and audit all songs in the database</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className="btn-ghost btn-sm" onClick={loadReport} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="btn-primary btn-sm" onClick={() => setUploadOpen(true)}>
            <Plus size={14} /> Upload Song
          </button>
          <button
            className="btn-neutral btn-sm"
            onClick={runBulkImport}
            disabled={importing}
          >
            <FileAudio size={14} />
            {importing ? 'Importing…' : 'Bulk Import from uploads/songs/'}
          </button>
        </div>
      </div>

      {/* Feedback message */}
      {msg && (
        <div className="success-banner" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{msg}</span>
          <button className="icon-btn" onClick={() => setMsg('')}><X size={14} /></button>
        </div>
      )}

      {/* Summary cards */}
      {summary && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: '0.75rem' }}>
          {[
            { label: 'Total in DB',     value: summary.total_db,      type: 'info' },
            { label: 'Files OK',        value: summary.ok,            type: 'ok' },
            { label: 'Missing Files',   value: summary.missing_files, type: summary.missing_files > 0 ? 'error' : 'ok' },
            { label: 'Not Imported',    value: summary.unimported,    type: summary.unimported > 0 ? 'warning' : 'ok' },
          ].map(({ label, value, type }) => (
            <div key={label} className="card" style={{ padding: '1rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: type === 'ok' ? '#34D399' : type === 'error' ? '#F87171' : type === 'warning' ? '#FCD34D' : 'var(--accent)' }}>
                {value}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Bulk import result */}
      {importResult && (
        <div className="card">
          <h3 style={{ marginBottom: '0.85rem', fontSize: '1rem', fontWeight: 700 }}>Bulk Import Result</h3>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
            <Badge type="ok">✓ {importResult.summary.imported} imported</Badge>
            <Badge type="info">↷ {importResult.summary.skipped} skipped (already in DB)</Badge>
            {importResult.summary.failed > 0 && <Badge type="error">✗ {importResult.summary.failed} failed</Badge>}
          </div>
          {importResult.imported.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {importResult.imported.map(s => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.45rem 0.75rem', background: 'var(--bg-elevated)', borderRadius: 8 }}>
                  <CheckCircle size={14} color="#34D399" />
                  <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{s.title}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{s.artist}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginLeft: 'auto' }}>{fmt(s.duration)}</span>
                </div>
              ))}
            </div>
          )}
          {importResult.failed.length > 0 && (
            <div style={{ marginTop: '0.75rem' }}>
              <p style={{ fontSize: '0.8rem', color: 'var(--danger)', marginBottom: '0.35rem' }}>Failed:</p>
              {importResult.failed.map(f => (
                <div key={f.file} style={{ display: 'flex', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0.3rem 0' }}>
                  <AlertCircle size={13} color="#F87171" />
                  <span style={{ fontWeight: 500 }}>{f.file}</span>
                  <span style={{ color: 'var(--text-muted)' }}>— {f.error}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Unimported files section */}
      {report?.unimported_files?.length > 0 && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>
              <AlertCircle size={16} style={{ verticalAlign: 'middle', marginRight: 6, color: '#FCD34D' }} />
              Unimported Files ({report.unimported_files.length})
            </h3>
            <button className="btn-primary btn-sm" onClick={runBulkImport} disabled={importing}>
              Import All
            </button>
          </div>
          <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
            These files are in <code style={{ background: 'var(--bg-elevated)', padding: '1px 5px', borderRadius: 4 }}>uploads/songs/</code> but have no DB record yet.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {report.unimported_files.map(f => (
              <div key={f} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.4rem 0.75rem', background: 'var(--bg-elevated)', borderRadius: 7 }}>
                <Music size={14} color="var(--text-muted)" />
                <span style={{ fontSize: '0.85rem', flex: 1 }}>{f}</span>
                <Badge type="warning">not imported</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DB songs table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '1rem 1.25rem 0.75rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>
            Database Songs ({report?.db_songs?.length ?? '…'})
          </h3>
        </div>
        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading…</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="song-list-table" style={{ minWidth: 600 }}>
              <thead>
                <tr>
                  <th style={{ width: 36 }}>ID</th>
                  <th>Title</th>
                  <th>Artist</th>
                  <th>Genre</th>
                  <th>Duration</th>
                  <th>File KB</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(report?.db_songs || []).map(s => (
                  <tr key={s.id}>
                    <td className="table-index">{s.id}</td>
                    <td>
                      <span style={{ fontWeight: 600, fontSize: '0.87rem' }}>{s.title}</span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.83rem' }}>{s.artist}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{s.genre}</td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)', fontSize: '0.83rem' }}>{fmt(s.duration)}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{s.file_kb}</td>
                    <td>
                      {s.status === 'ok'
                        ? <Badge type="ok">✓ OK</Badge>
                        : <Badge type="error">✗ Missing file</Badge>}
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="icon-btn"
                          style={{ color: 'var(--danger)' }}
                          title="Delete from DB"
                          disabled={deleting === s.id}
                          onClick={() => deleteSong(s.id, s.title)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {(!report?.db_songs || report.db_songs.length === 0) && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                      No songs in database. Upload MP3s or run Bulk Import.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Import instructions */}
      <div className="card">
        <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.85rem' }}>
          How to import MP3 files
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.87rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <p><strong style={{ color: 'var(--text-primary)' }}>Option 1 — Upload via this page:</strong> Click "Upload Song" above. Metadata is auto-extracted from ID3 tags. You can override any field.</p>
          <p><strong style={{ color: 'var(--text-primary)' }}>Option 2 — Bulk import:</strong><br/>
            1. Copy your <code style={{ background: 'var(--bg-elevated)', padding: '1px 5px', borderRadius: 4 }}>.mp3</code> files into:<br/>
            <code style={{ background: 'var(--bg-elevated)', padding: '2px 8px', borderRadius: 4, display: 'inline-block', marginTop: 4 }}>
              backend/uploads/songs/
            </code><br/>
            2. Click <strong>"Bulk Import from uploads/songs/"</strong> above.<br/>
            3. The system reads ID3 tags automatically. Files without tags use the filename as the title.
          </p>
          <p><strong style={{ color: 'var(--text-primary)' }}>Duration extraction:</strong> Duration is read directly from the audio file header using mutagen — the value in the database always matches the actual file.</p>
          <p><strong style={{ color: 'var(--text-primary)' }}>Missing files:</strong> Songs whose audio files have been deleted show as "Missing file" above and are automatically excluded from the Songs Library and playback.</p>
        </div>
      </div>

      {/* Upload modal */}
      {uploadOpen && (
        <div className="modal-overlay" onClick={() => setUploadOpen(false)}>
          <div className="modal-content card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Upload New Song</h3>
              <button className="modal-close-btn" onClick={() => setUploadOpen(false)}><X size={18} /></button>
            </div>
            {upError && <div className="error-banner" style={{ marginBottom: '1rem' }}>{upError}</div>}
            <form className="form-stack" onSubmit={handleUpload}>
              <div className="form-group">
                <label>MP3 File *</label>
                <input type="file" accept=".mp3,.wav,audio/mpeg" required
                  onChange={e => setUpFile(e.target.files[0] || null)} />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Metadata (title, artist, duration) is auto-extracted from the file. Override below if needed.
                </span>
              </div>
              <div className="form-group">
                <label>Title (auto-detected)</label>
                <input value={upTitle} placeholder="Leave blank to use ID3 tag or filename"
                  onChange={e => setUpTitle(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Artist (auto-detected)</label>
                <input value={upArtist} placeholder="Leave blank to use ID3 tag"
                  onChange={e => setUpArtist(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Genre</label>
                <input value={upGenre} placeholder="Pop, Rock, Ambient…"
                  onChange={e => setUpGenre(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Album</label>
                <input value={upAlbum} placeholder="Optional"
                  onChange={e => setUpAlbum(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Cover Image (optional)</label>
                <input type="file" accept="image/*"
                  onChange={e => setUpCover(e.target.files[0] || null)} />
              </div>
              <button type="submit" className="btn-primary" disabled={upLoading} style={{ marginTop: '0.4rem' }}>
                {upLoading ? 'Uploading…' : 'Upload & Import'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
