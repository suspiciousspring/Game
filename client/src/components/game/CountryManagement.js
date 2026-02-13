import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { useAuthStore } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import toast from 'react-hot-toast';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const CountryManagement = () => {
  const { token, user, gatherResources, updateUser } = useAuthStore();
  const { provincesInvalidated, clearProvincesInvalidated } = useGameStore();
  const [provinces, setProvinces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchProvinces = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await axios.get(`${API_BASE_URL}/game/my-provinces`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setProvinces(response.data.provinces);
    } catch (err) {
      setError('Failed to load provinces');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    fetchProvinces();
  }, [token, fetchProvinces]);

  useEffect(() => {
    if (!token || !provincesInvalidated) return;
    clearProvincesInvalidated();
    fetchProvinces();
  }, [provincesInvalidated, token, fetchProvinces, clearProvincesInvalidated]);

  const handleGatherResources = async () => {
    try {
      const result = await gatherResources();
      if (result.success) {
        toast.success('Resources gathered successfully!');
        // Refresh provinces
        const response = await axios.get(`${API_BASE_URL}/game/my-provinces`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setProvinces(response.data.provinces);
      } else {
        toast.error(result.error || 'Failed to gather resources');
      }
    } catch (err) {
      toast.error('Failed to gather resources');
    }
  };

  return (
    <div style={{ 
      padding: '16px', 
      height: '100%',
      overflowY: 'auto',
      width: '100%',
      boxSizing: 'border-box',
      overflowX: 'hidden'
    }}>
      <h2 style={{ color: '#00d4ff', marginBottom: 24, fontSize: '18px', wordWrap: 'break-word' }}>Country Management</h2>
      
      {/* Resource Gathering Button */}
      {provinces.length > 0 && (
        <button
          onClick={handleGatherResources}
          style={{
            background: '#00d4ff',
            color: '#fff',
            border: 'none',
            borderRadius: '6px',
            padding: '10px 16px',
            fontSize: '13px',
            fontWeight: 'bold',
            cursor: 'pointer',
            marginBottom: '16px',
            width: '100%',
            boxSizing: 'border-box'
          }}
        >
          Gather Resources from All Provinces
        </button>
      )}
      
      {loading && <div style={{ color: '#00d4ff', textAlign: 'center', padding: '20px' }}>Loading provinces...</div>}
      {error && <div style={{ color: 'red', padding: '10px', wordWrap: 'break-word' }}>{error}</div>}
      {!loading && !error && provinces.length === 0 && <div style={{ padding: '20px', textAlign: 'center' }}>You do not own any provinces yet.</div>}
      {!loading && !error && provinces.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
          {provinces.map((province) => (
            <div key={province.id} style={{ 
              background: '#16213e', 
              borderRadius: 8, 
              padding: 12, 
              border: '1px solid #0f3460',
              fontSize: '14px',
              width: '100%',
              boxSizing: 'border-box',
              wordWrap: 'break-word'
            }}>
              <h4 style={{ color: '#00d4ff', margin: '0 0 8px 0', fontSize: '16px', wordWrap: 'break-word' }}>{province.name}</h4>
              <div style={{ color: '#a0a0a0', marginBottom: 6, fontSize: '12px', wordWrap: 'break-word' }}>Country: {province.countryName}</div>
              <div style={{ marginBottom: 6 }}>
                <strong style={{ fontSize: '12px' }}>Current Resources:</strong>
                <div style={{ fontSize: '11px', marginLeft: 8 }}>
                  {province.resources && Object.entries(province.resources).map(([key, value]) => (
                    <div key={key} style={{ wordWrap: 'break-word' }}>{key}: {Math.floor(value || 0).toLocaleString()}</div>
                  ))}
                </div>
              </div>
              <div style={{ marginBottom: 6 }}>
                <strong style={{ fontSize: '12px' }}>Production/Hour:</strong>
                <div style={{ fontSize: '11px', marginLeft: 8, color: '#4ecdc4' }}>
                  {province.production && Object.entries(province.production).map(([key, value]) => (
                    <div key={key} style={{ wordWrap: 'break-word' }}>{key}: +{Math.floor(value || 0).toLocaleString()}/hr</div>
                  ))}
                </div>
              </div>
              <div style={{ marginBottom: 6, fontSize: '12px' }}>
                <strong>Population:</strong> {Math.floor(province.population?.total || 0).toLocaleString()}
              </div>
              <div style={{ fontSize: '12px' }}>
                <strong>Stability:</strong> H:{province.population?.happiness || 0}, L:{province.population?.loyalty || 0}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CountryManagement; 