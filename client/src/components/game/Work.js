import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../stores/authStore';
import axios from 'axios';
import toast from 'react-hot-toast';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const Work = () => {
  const { user, token, updateUser } = useAuthStore();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const fetchStatus = async () => {
    if (!token) return;
    try {
      const { data } = await axios.get(`${API_BASE_URL}/game/work-status`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setStatus(data || { canWork: true, rewards: { credits: 50, energy: 25, materials: 15, food: 10 } });
      setCountdown((data?.cooldownRemaining ?? 0));
    } catch {
      setStatus({ canWork: true, rewards: { credits: 50, energy: 25, materials: 15, food: 10 }, cooldownMinutes: 5 });
    }
  };

  useEffect(() => {
    fetchStatus();
  }, [token]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          fetchStatus();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const handleWork = async () => {
    if (!token || loading || (status && !status.canWork)) return;
    setLoading(true);
    try {
      const { data } = await axios.post(`${API_BASE_URL}/game/work`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.success) {
        updateUser({ resources: data.resources });
        setStatus({ ...status, canWork: false, cooldownRemaining: 300 });
        setCountdown(300);
        const e = data.earned || {};
        toast.success(`Work complete! +${e.credits || 0} credits, +${e.energy || 0} energy, +${e.materials || 0} materials`);
        fetchStatus();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to work';
      toast.error(msg);
      if (err.response?.data?.cooldownRemaining) {
        setCountdown(err.response.data.cooldownRemaining);
      }
      fetchStatus();
    } finally {
      setLoading(false);
    }
  };

  const canWork = status?.canWork !== false;
  const rewards = status?.rewards || { credits: 50, energy: 25, materials: 15, food: 10 };

  return (
    <div style={{
      padding: '24px',
      background: 'rgba(22, 33, 62, 0.95)',
      borderRadius: 12,
      border: '1px solid rgba(0, 212, 255, 0.4)',
      maxWidth: 420,
      minHeight: 200,
      boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
    }}>
      <h2 style={{ color: '#00d4ff', marginBottom: 8 }}>Work</h2>
      <p style={{ color: '#a0a0a0', fontSize: 14, marginBottom: 20 }}>
        Complete a work shift to earn resources. {status?.cooldownMinutes || 5} minute cooldown between sessions.
      </p>

      <div style={{
        background: 'rgba(0,0,0,0.3)',
        padding: 16,
        borderRadius: 8,
        marginBottom: 20,
      }}>
        <div style={{ fontSize: 12, color: '#888', marginBottom: 8 }}>Rewards per session</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <span style={{ color: '#00d4ff' }}>+{rewards.credits} credits</span>
          <span style={{ color: '#ffaa00' }}>+{rewards.energy} energy</span>
          <span style={{ color: '#88cc88' }}>+{rewards.materials} materials</span>
          <span style={{ color: '#ffcc66' }}>+{rewards.food} food</span>
        </div>
      </div>

      {canWork ? (
        <button
          onClick={handleWork}
          disabled={loading}
          style={{
            width: '100%',
            padding: '14px 20px',
            background: loading ? '#444' : 'linear-gradient(135deg, #00d4ff 0%, #0099aa 100%)',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            fontSize: 16,
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Working...' : 'Work'}
        </button>
      ) : (
        <div style={{
          padding: 14,
          background: 'rgba(255,170,0,0.1)',
          borderRadius: 8,
          color: '#ffaa00',
          textAlign: 'center',
        }}>
          Rest required. Next work in <strong>{countdown}</strong>s
        </div>
      )}
    </div>
  );
};

export default Work;
