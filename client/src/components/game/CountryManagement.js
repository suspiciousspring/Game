import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuthStore } from '../../stores/authStore';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const CountryManagement = () => {
  const { token } = useAuthStore((state) => ({ token: state.token }));
  const [provinces, setProvinces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchProvinces = async () => {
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
    };
    fetchProvinces();
  }, [token]);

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
                <strong style={{ fontSize: '12px' }}>Resources:</strong>
                <div style={{ fontSize: '11px', marginLeft: 8 }}>
                  {province.resources && Object.entries(province.resources).slice(0, 3).map(([key, value]) => (
                    <div key={key} style={{ wordWrap: 'break-word' }}>{key}: {value}</div>
                  ))}
                </div>
              </div>
              <div style={{ marginBottom: 6, fontSize: '12px' }}>
                <strong>Population:</strong> {province.population?.total || 0}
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