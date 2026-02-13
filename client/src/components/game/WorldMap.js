import React, { useEffect, useState } from 'react';
import { ComposableMap, Geographies, Geography, ZoomableGroup } from 'react-simple-maps';
import axios from 'axios';
import { useAuthStore } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import toast from 'react-hot-toast';

const geoUrl = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
const statesUrl = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";
const admin1Url = "https://raw.githubusercontent.com/martynafford/natural-earth-geojson/master/50m/cultural/ne_50m_admin_1_states_provinces.json";
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const WorldMap = () => {
  const { user, claimCountry, claimProvince, token } = useAuthStore();
  const invalidateProvinces = useGameStore((s) => s.invalidateProvinces);
  const [provinces, setProvinces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProvince, setSelectedProvince] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingCountry, setPendingCountry] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchProvinces = async () => {
      setLoading(true);
      setError(null); // Clear any previous errors
      setSelectedProvince(null); // Clear any selected province
      setShowConfirm(false); // Clear any confirmation dialogs
      try {
        // Fetch provinces for multiple countries to populate the map
        const countries = [
          'United States', 'Canada', 'Mexico', 'Brazil', 'Argentina', 'Chile', 'Peru', 'Colombia', 'Venezuela',
          'United Kingdom', 'France', 'Germany', 'Spain', 'Italy', 'Netherlands', 'Belgium', 'Switzerland', 'Austria', 'Poland', 'Czech Republic',
          'Russia', 'China', 'Japan', 'India', 'Australia', 'New Zealand', 'South Korea', 'Thailand', 'Vietnam', 'Malaysia', 'Indonesia', 'Philippines',
          'South Africa', 'Egypt', 'Nigeria', 'Kenya', 'Morocco', 'Algeria', 'Tunisia', 'Ethiopia', 'Ghana',
          'Turkey', 'Iran', 'Iraq', 'Saudi Arabia', 'Pakistan', 'Bangladesh', 'Myanmar', 'Sri Lanka'
        ];
        const allProvinces = [];
        
        for (const country of countries) {
          try {
            const response = await axios.get(`${API_BASE_URL}/game/country-provinces/${country}`);
            if (response.data.provinces) {
              allProvinces.push(...response.data.provinces);
            }
          } catch (err) {
            console.log(`No provinces found for ${country}`);
          }
        }
        
        setProvinces(allProvinces);
      } catch (err) {
        console.error('Error fetching provinces:', err);
        setProvinces([]);
      } finally {
        setLoading(false);
      }
    };
    fetchProvinces();
  }, []);

  // Cleanup effect to clear all states when component unmounts
  useEffect(() => {
    return () => {
      setError(null);
      setSelectedProvince(null);
      setShowConfirm(false);
      setPendingCountry(null);
    };
  }, []);

  const handleProvinceClick = (geo) => {
    const countryName = geo.properties.name;
    const countryProvinces = provinces.filter(p => p.countryName === countryName);
    
    if (countryProvinces.length > 0) {
      // Find an unclaimed province in this country
      const unclaimedProvince = countryProvinces.find(p => !p.ownerId);
      
      if (unclaimedProvince) {
        if (!user?.country) {
          // First time claiming - claim the country
          setPendingCountry(countryName);
          setShowConfirm(true);
        } else {
          // Already have a country - show province details
          setSelectedProvince(unclaimedProvince);
        }
      } else {
        // All provinces claimed - show first province details
        setSelectedProvince(countryProvinces[0]);
      }
    } else {
      // No provinces found for this country - treat as country claim
      if (!user?.country) {
        setPendingCountry(countryName);
      setShowConfirm(true);
      }
    }
  };

  const handleConfirmCountry = async () => {
    try {
      const result = await claimCountry(pendingCountry);
      if (result.success) {
        toast.success(`Successfully claimed a province in ${pendingCountry}!`);
        setShowConfirm(false);
        // Refresh provinces
        window.location.reload();
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    } catch (e) {
      setError('Failed to claim province.');
      toast.error('Failed to claim province.');
    }
  };

  // Claim additional province for a fee
  const handleClaimProvince = async (province) => {
    try {
      console.log('Attempting to claim province:', province.name, 'in country:', province.countryName);
      const result = await claimProvince(province.countryName);
      console.log('Claim province result:', result);
      
      if (result.success) {
        toast.success(`Province claimed successfully for 500 credits!`);
        setSelectedProvince(null);
        invalidateProvinces();
        
        // Refresh only this country's provinces (one request instead of 45+)
        try {
          const response = await axios.get(`${API_BASE_URL}/game/country-provinces/${province.countryName}`);
          if (response.data && response.data.provinces) {
            setProvinces(prev => {
              const otherProvinces = prev.filter(p => p.countryName !== province.countryName);
              return [...otherProvinces, ...response.data.provinces];
            });
          }
        } catch (refreshError) {
          console.error('Error refreshing provinces:', refreshError);
        }
      } else {
        const errorMsg = result.error || 'Failed to claim province';
        toast.error(errorMsg);
        console.error('Province claim failed:', errorMsg);
      }
    } catch (e) {
      const errorMsg = e.response?.data?.message || e.response?.data?.error || e.message || 'Failed to claim province';
      toast.error(errorMsg);
      console.error('Province claim error:', e);
      console.error('Error details:', e.response?.data);
    }
  };

  const getProvinceColor = (geo) => {
    const countryName = geo.properties.name;
    const countryProvinces = provinces.filter(p => p.countryName === countryName);
    
    if (countryProvinces.length === 0) {
      return '#1a1a2e'; // No provinces - neutral
    }
    
    const ownedProvinces = countryProvinces.filter(p => p.ownerId);
    const totalProvinces = countryProvinces.length;
    
    if (ownedProvinces.length === 0) {
      return '#444'; // Unclaimed provinces
    } else if (ownedProvinces.length === totalProvinces) {
      return '#00d4ff'; // Fully claimed
    } else {
      return '#4ecdc4'; // Partially claimed
    }
  };

  const getProvinceBorderStyle = (geo) => {
    const countryName = geo.properties.name;
    const countryProvinces = provinces.filter(p => p.countryName === countryName);
    
    if (countryProvinces.length > 0) {
      // Countries with provinces get thicker borders to show provincial divisions
      return {
        stroke: '#0f3460',
        strokeWidth: 1.5,
        strokeDasharray: countryProvinces.length > 3 ? '2,2' : 'none' // Dashed borders for countries with many provinces
      };
    }
    
    return {
      stroke: '#0f3460',
      strokeWidth: 0.5
    };
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {loading && <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 1000, color: '#00d4ff' }}>Loading provinces...</div>}
      <ComposableMap 
        projection="geoMercator" 
        projectionConfig={{ scale: 147 }} 
        style={{ width: '100%', height: '100%' }}
      >
        <ZoomableGroup>
          {/* Countries Layer */}
          <Geographies geography={geoUrl}>
            {({ geographies }) =>
              geographies.map((geo) => {
                const hasProvinces = provinces.some(p => p.countryName === geo.properties.name);
                const color = getProvinceColor(geo);
                const borderStyle = getProvinceBorderStyle(geo);
                
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    onClick={() => handleProvinceClick(geo)}
                    style={{
                      default: {
                        fill: color,
                        stroke: borderStyle.stroke,
                        strokeWidth: borderStyle.strokeWidth,
                        strokeDasharray: borderStyle.strokeDasharray,
                        outline: 'none',
                        cursor: hasProvinces ? 'pointer' : 'default',
                      },
                      hover: {
                        fill: hasProvinces ? '#16213e' : color,
                        stroke: hasProvinces ? '#00d4ff' : borderStyle.stroke,
                        strokeWidth: hasProvinces ? 2 : borderStyle.strokeWidth,
                        strokeDasharray: borderStyle.strokeDasharray,
                        outline: 'none',
                      },
                      pressed: {
                        fill: hasProvinces ? '#0f3460' : color,
                        stroke: hasProvinces ? '#00d4ff' : borderStyle.stroke,
                        strokeWidth: hasProvinces ? 2 : borderStyle.strokeWidth,
                        strokeDasharray: borderStyle.strokeDasharray,
                        outline: 'none',
                      },
                    }}
                  />
                );
              })
            }
          </Geographies>
          
          {/* US States — provincial borders within US */}
          <Geographies geography={statesUrl}>
            {({ geographies }) =>
              geographies.map((geo) => (
                <Geography
                  key={geo.rsmKey}
                  geography={geo}
                  style={{
                    default: { fill: 'transparent', stroke: '#4a6fa5', strokeWidth: 0.8, outline: 'none', pointerEvents: 'none' },
                    hover: { fill: 'transparent', stroke: '#4a6fa5', strokeWidth: 0.8, outline: 'none', pointerEvents: 'none' },
                    pressed: { fill: 'transparent', stroke: '#4a6fa5', strokeWidth: 0.8, outline: 'none', pointerEvents: 'none' },
                  }}
                />
              ))
            }
          </Geographies>
          {/* Global admin-1 (states/provinces) — provincial borders for all countries except US */}
          <Geographies geography={admin1Url}>
            {({ geographies }) =>
              geographies
                .filter((geo) => {
                  const name = (geo.properties && geo.properties.adm0_name) || '';
                  return name !== 'United States of America';
                })
                .map((geo, i) => (
                  <Geography
                    key={geo.rsmKey || `admin1-${i}-${(geo.properties && geo.properties.name) || ''}`}
                    geography={geo}
                    style={{
                      default: { fill: 'transparent', stroke: '#4a6fa5', strokeWidth: 0.6, outline: 'none', pointerEvents: 'none' },
                      hover: { fill: 'transparent', stroke: '#4a6fa5', strokeWidth: 0.6, outline: 'none', pointerEvents: 'none' },
                      pressed: { fill: 'transparent', stroke: '#4a6fa5', strokeWidth: 0.6, outline: 'none', pointerEvents: 'none' },
                    }}
                  />
                ))
            }
          </Geographies>
        </ZoomableGroup>
      </ComposableMap>

      {/* Province details modal */}
      {selectedProvince && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: '#1a1a2e', padding: 32, borderRadius: 12, minWidth: 320, maxWidth: '90vw' }}>
            <h3 style={{ color: '#00d4ff', marginBottom: 16 }}>{selectedProvince.name}</h3>
            <div style={{ marginBottom: 12 }}>
              <strong>Country:</strong> {selectedProvince.countryName}
            </div>
            <div style={{ marginBottom: 12 }}>
              <strong>Status:</strong> {selectedProvince.ownerId ? 'Claimed' : 'Unclaimed'}
            </div>
            {selectedProvince.resources && (
              <div style={{ marginBottom: 12 }}>
                <strong>Resources:</strong>
                <div style={{ marginLeft: 16, fontSize: '14px' }}>
                  {Object.entries(selectedProvince.resources).map(([key, value]) => (
                    <div key={key}>{key}: {value}</div>
                  ))}
                </div>
              </div>
            )}
            {selectedProvince.population && (
              <div style={{ marginBottom: 12 }}>
                <strong>Population:</strong> {selectedProvince.population.total?.toLocaleString() || 'Unknown'}
              </div>
            )}
            
            {/* Show claim button if unclaimed and user already owns a country */}
            {!selectedProvince.ownerId && user?.country && (() => {
              const credits = (user?.resources?.credits != null) ? user.resources.credits : 0;
              const canAfford = credits >= 500;
              return (
                <button
                  onClick={() => canAfford && handleClaimProvince(selectedProvince)}
                  disabled={!canAfford}
                  style={{ 
                    marginTop: 16, 
                    background: canAfford ? '#00d4ff' : '#444', 
                    color: '#fff', 
                    border: 'none', 
                    padding: '8px 16px', 
                    borderRadius: 6, 
                    cursor: canAfford ? 'pointer' : 'not-allowed',
                    width: '100%',
                    opacity: canAfford ? 1 : 0.6
                  }}
                >
                  {canAfford ? 'Claim for 500 credits' : `Claim for 500 credits (you have ${credits})`}
                </button>
              );
            })()}
            <button 
              onClick={() => setSelectedProvince(null)} 
              style={{ 
                marginTop: 16, 
                marginLeft: 12, 
                background: '#666', 
                color: '#fff', 
                border: 'none', 
                padding: '8px 16px', 
                borderRadius: 6, 
                cursor: 'pointer' 
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Country selection confirmation modal */}
      {showConfirm && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: '#1a1a2e', padding: 32, borderRadius: 12, minWidth: 320 }}>
            <h2 style={{ color: '#00d4ff' }}>Claim a province in {pendingCountry}?</h2>
            <p>Are you sure you want to claim a province in <b>{pendingCountry}</b>?</p>
            {error && <div style={{ color: 'red', marginBottom: 8 }}>{error}</div>}
            <button onClick={handleConfirmCountry} style={{ marginRight: 12, background: '#00d4ff', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}>
              Yes, Claim
            </button>
            <button onClick={() => {
              setShowConfirm(false);
              setError(null);
              setPendingCountry(null);
            }} style={{ background: '#666', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Map Legend */}
      <div style={{ 
        position: 'absolute', 
        bottom: 20, 
        left: 20, 
        background: 'rgba(22, 33, 62, 0.9)', 
        padding: '12px 16px', 
        borderRadius: '8px', 
        border: '1px solid #0f3460',
        fontSize: '12px',
        color: '#e0e0e0',
        maxWidth: '200px'
      }}>
        <div style={{ marginBottom: '8px', fontWeight: 'bold', color: '#00d4ff' }}>Map Legend</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', background: '#444', borderRadius: '2px' }}></div>
            <span>Unclaimed Provinces</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', background: '#4ecdc4', borderRadius: '2px' }}></div>
            <span>Partially Claimed</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', background: '#00d4ff', borderRadius: '2px' }}></div>
            <span>Fully Claimed</span>
          </div>
          <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #0f3460' }}>
            <div style={{ fontSize: '11px', color: '#ccc', marginBottom: '4px' }}>Borders</div>
            <div style={{ fontSize: '10px', color: '#999' }}>
              • Thick = countries with provinces; dashed = many provinces<br/>
              • <span style={{ color: '#4a6fa5' }}>Blue lines</span> = provincial borders (US states, plus states/provinces worldwide)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorldMap; 