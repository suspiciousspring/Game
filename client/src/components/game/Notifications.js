import React from 'react';
import { useGameStore } from '../../stores/gameStore';

function timeAgo(iso) {
  if (!iso) return '';
  const sec = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (sec < 60) return 'Just now';
  if (sec < 3600) return `${Math.floor(sec / 60)} min${sec >= 120 ? 's' : ''} ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} hr${sec >= 7200 ? 's' : ''} ago`;
  if (sec < 604800) return `${Math.floor(sec / 86400)} day${sec >= 172800 ? 's' : ''} ago`;
  return new Date(iso).toLocaleDateString();
}

const Notifications = ({ onClose }) => {
  const notifications = useGameStore((s) => s.notifications);

  return (
    <div style={{ padding: 32, maxWidth: 420 }}>
      <h3 style={{ color: '#00d4ff', marginBottom: 16 }}>Notifications</h3>
      {notifications.length === 0 ? (
        <p style={{ color: '#a0a0a0' }}>No notifications yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {notifications.map((n) => (
            <div
              key={n.id}
              style={{
                padding: 12,
                background: n.type === 'achievement' ? 'rgba(78, 205, 196, 0.15)' : 'rgba(22, 33, 62, 0.95)',
                borderRadius: 8,
                border: '1px solid rgba(0, 212, 255, 0.3)',
              }}
            >
              <div style={{ fontSize: 12, color: '#888', marginBottom: 4 }}>
                {n.timestamp ? timeAgo(n.timestamp) : '—'}
              </div>
              <div style={{ fontWeight: 600, color: '#fff', marginBottom: 4 }}>{n.title}</div>
              <div style={{ fontSize: 14, color: '#ccc' }}>{n.body}</div>
              {n.achievement?.description && (
                <div style={{ fontSize: 12, color: '#4ecdc4', marginTop: 4 }}>{n.achievement.description}</div>
              )}
            </div>
          ))}
        </div>
      )}
      {onClose && (
        <button
          onClick={onClose}
          style={{
            marginTop: 20,
            padding: '8px 16px',
            background: '#0f3460',
            color: '#00d4ff',
            border: '1px solid #00d4ff',
            borderRadius: 8,
            cursor: 'pointer',
          }}
        >
          Close
        </button>
      )}
    </div>
  );
};

export default Notifications;
