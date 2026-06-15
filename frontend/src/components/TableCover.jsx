import React, { useState } from 'react';
import { Music } from 'lucide-react';
import { mediaUrl } from '../api/client';

const GRADS = [
  'linear-gradient(135deg,#8E2DE2,#4A00E0)',
  'linear-gradient(135deg,#FF6B35,#C42B2B)',
  'linear-gradient(135deg,#43CEA2,#185A9D)',
  'linear-gradient(135deg,#F7971E,#FFD200)',
  'linear-gradient(135deg,#DA22FF,#9733EE)',
];

export default function TableCover({ song }) {
  const [err, setErr] = useState(false);
  const src = song.cover_image && !err ? mediaUrl(song.cover_image) : null;
  const grad = GRADS[(song.id || 0) % GRADS.length];

  return (
    <div className="table-song-cover">
      {src ? (
        <img src={src} alt={song.title} onError={() => setErr(true)} />
      ) : (
        <div style={{ width: '100%', height: '100%', background: grad, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 5 }}>
          <Music size={14} color="rgba(255,255,255,0.7)" />
        </div>
      )}
    </div>
  );
}
