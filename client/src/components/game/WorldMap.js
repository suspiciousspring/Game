import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { ComposableMap, Geographies, Geography, ZoomableGroup } from 'react-simple-maps';
import axios from 'axios';
import { useAuthStore, useApiBaseUrl } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import toast from 'react-hot-toast';

const geoUrl = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
// Admin-1 sources: try local (fast) first, then 10m CDN (global), fallback to 50m (4 countries)
const ADMIN1_LOCAL = "/ne_10m_admin_1_states_provinces.geojson";
const ADMIN1_10M_CDN = "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_10m_admin_1_states_provinces.geojson";
const ADMIN1_50M_CDN = "https://cdn.jsdelivr.net/gh/martynafford/natural-earth-geojson@master/50m/cultural/ne_50m_admin_1_states_provinces.json";

// Must match server game.js COUNTRY_ALIASES for consistent claiming
const COUNTRY_ALIASES = {
  'United States of America': 'United States',
  'Russian Federation': 'Russia',
  "Democratic People's Republic of Korea": 'North Korea',
  "Lao People's Democratic Republic": 'Laos',
  "Democratic Republic of the Congo": 'Congo',
  "Republic of the Congo": 'Congo (Brazzaville)',
  "United Republic of Tanzania": 'Tanzania',
  "Côte d'Ivoire": "Cote d'Ivoire",
  "Côte D'Ivoire": "Cote d'Ivoire",
  'Syrian Arab Republic': 'Syria',
  "Iran (Islamic Republic of)": 'Iran',
  'Viet Nam': 'Vietnam',
  'Brunei Darussalam': 'Brunei',
  'Bolivia (Plurinational State of)': 'Bolivia',
  'Venezuela (Bolivarian Republic of)': 'Venezuela',
  'Republic of Korea': 'South Korea',
  "People's Republic of China": 'China',
  "Taiwan Province of China": 'Taiwan',
  'The Bahamas': 'Bahamas',
  'Republic of India': 'India',
  'Kingdom of Norway': 'Norway',
  'Czech Republic': 'Czechia',
  'The Gambia': 'Gambia',
  'Federated States of Micronesia': 'Micronesia',
  'Republic of Moldova': 'Moldova',
  'The former Yugoslav Republic of Macedonia': 'North Macedonia',
};

function normalizeCountryName(name) {
  if (!name || typeof name !== 'string') return name || '';
  const t = name.trim();
  return COUNTRY_ALIASES[t] || t;
}

function getGeoCountry(geo) {
  const p = geo.properties || {};
  return normalizeCountryName(p.admin || p.adm0_name || p.name || '');
}

function getGeoProvince(geo) {
  const p = geo.properties || {};
  return (p.name || '').trim();
}

function getGeoAdm1Code(geo) {
  const p = geo.properties || {};
  return (p.adm1_code || '').trim() || null;
}

async function fetchWithTimeout(url, timeoutMs = 60000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  const res = await fetch(url, { signal: controller.signal });
  clearTimeout(id);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const WorldMap = ({ onOpenManageTerritory, onViewOtherTerritory }) => {
  const apiBaseUrl = useApiBaseUrl();
  const { user, claimCountry, claimProvince, updateUser } = useAuthStore();
  const invalidateProvinces = useGameStore((s) => s.invalidateProvinces);
  const [provincesByKey, setProvincesByKey] = useState({});
  const [loading, setLoading] = useState(true);
  const [admin1Data, setAdmin1Data] = useState(null);
  const [selectedGeo, setSelectedGeo] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingGeo, setPendingGeo] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadAdmin1 = async () => {
      const base = process.env.PUBLIC_URL || '';
      const urls = [
        base + ADMIN1_LOCAL,
        ADMIN1_10M_CDN,
        ADMIN1_50M_CDN,
      ];
      for (const url of urls) {
        try {
          const data = await fetchWithTimeout(url, url.includes('10m') ? 90000 : 30000);
          if (data?.features?.length) {
            setAdmin1Data(data);
            return;
          }
        } catch (e) {
          console.warn(`Admin-1 fetch failed for ${url}:`, e.message);
        }
      }
      setAdmin1Data({ type: 'FeatureCollection', features: [] });
    };
    loadAdmin1();
  }, []);

  useEffect(() => {
    const fetchProvinces = async () => {
      setLoading(true);
      setError(null);
      setSelectedGeo(null);
      setShowConfirm(false);
      setPendingGeo(null);
      try {
        const response = await axios.get(`${apiBaseUrl}/game/provinces-map`);
        setProvincesByKey(response.data.byKey || {});
      } catch (err) {
        console.error('Error fetching provinces:', err);
        setProvincesByKey({});
      } finally {
        setLoading(false);
      }
    };
    fetchProvinces();
  }, []);

  const lookupProvince = useMemo(() => {
    return (adm1Code, countryName, provinceName) => {
      if (adm1Code && provincesByKey[adm1Code]) return provincesByKey[adm1Code];
      const nameKey = `${countryName}|${provinceName}`;
      return provincesByKey[nameKey] || null;
    };
  }, [provincesByKey]);

  // Precompute color per province key to avoid repeated lookups for thousands of geographies
  const provinceColorMap = useMemo(() => {
    const m = {};
    for (const [key, rec] of Object.entries(provincesByKey)) {
      m[key] = rec.ownerId === user?.id ? '#00d4ff' : rec.ownerId ? '#cc3333' : '#444';
    }
    return m;
  }, [provincesByKey, user?.id]);

  const getProvinceColor = useCallback((geo) => {
    const adm1 = getGeoAdm1Code(geo);
    if (adm1 && provinceColorMap[adm1] !== undefined) return provinceColorMap[adm1];
    const nameKey = `${getGeoCountry(geo)}|${getGeoProvince(geo)}`;
    return provinceColorMap[nameKey] || '#444';
  }, [provinceColorMap]);

  const handleAdmin1Click = (geo) => {
    const country = getGeoCountry(geo);
    const province = getGeoProvince(geo);
    const adm1Code = getGeoAdm1Code(geo);
    if (!country) return;
    const record = lookupProvince(adm1Code, country, province);
    if (record?.ownerId && record.ownerId !== user?.id) return;

    if (!user?.country) {
      setPendingGeo({ country, province, adm1Code });
      setShowConfirm(true);
    } else {
      setSelectedGeo({ country, province, adm1Code, record });
    }
  };

  const handleCountryClick = (geo) => {
    const country = normalizeCountryName(geo.properties?.name || '');
    if (!country) return;
    if (!user?.country) {
      setPendingGeo({ country, province: '', adm1Code: null });
      setShowConfirm(true);
    } else {
      setSelectedGeo({ country, province: country, adm1Code: null, record: null });
    }
  };

  const buildPayload = (g) => {
    const p = { countryName: g.country };
    if (g.adm1Code) p.adm1Code = g.adm1Code;
    if (g.province) p.provinceName = g.province;
    return p;
  };

  const handleConfirmCountry = async () => {
    if (!pendingGeo) return;
    try {
      const result = await claimCountry(buildPayload(pendingGeo));
      if (result.success) {
        if (result.data?.newAchievement) {
          useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: result.data.newAchievement.name, achievement: result.data.newAchievement });
          if (result.data.achievements) updateUser({ achievements: result.data.achievements });
          toast.success(`Achievement: ${result.data.newAchievement.name}`, { icon: '🏆', duration: 5000 });
        }
        toast.success(`Successfully claimed ${pendingGeo.province || 'a province'} in ${pendingGeo.country}!`);
        setShowConfirm(false);
        setPendingGeo(null);
        const r = await axios.get(`${apiBaseUrl}/game/provinces-map`);
        setProvincesByKey(r.data.byKey || {});
        invalidateProvinces();
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    } catch (e) {
      setError('Failed to claim province.');
      toast.error('Failed to claim province.');
    }
  };

  const handleClaimProvince = async () => {
    if (!selectedGeo) return;
    try {
      const result = await claimProvince(buildPayload(selectedGeo));
      if (result.success) {
        if (result.data?.newAchievement) {
          useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: result.data.newAchievement.name, achievement: result.data.newAchievement });
          if (result.data.achievements) updateUser({ achievements: result.data.achievements });
          toast.success(`Achievement: ${result.data.newAchievement.name}`, { icon: '🏆', duration: 5000 });
        }
        if (result.data?.resources) updateUser({ resources: result.data.resources });
        toast.success(`Province claimed successfully for 500 credits!`);
        setSelectedGeo(null);
        invalidateProvinces();
        const r = await axios.get(`${apiBaseUrl}/game/provinces-map`);
        setProvincesByKey(r.data.byKey || {});
      } else {
        toast.error(result.error || 'Failed to claim province');
      }
    } catch (e) {
      toast.error(e.response?.data?.message || e.message || 'Failed to claim province');
    }
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {loading && (
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 1000, color: '#00d4ff' }}>
          Loading map...
        </div>
      )}
      {!loading && !admin1Data && (
        <div style={{ position: 'absolute', bottom: 50, left: 20, fontSize: 11, color: '#888' }}>
          Loading provincial borders...
        </div>
      )}
      <ComposableMap
        projection="geoMercator"
        projectionConfig={{ scale: 147 }}
        style={{ width: '100%', height: '100%' }}
      >
        <ZoomableGroup>
          {/* Country layer - clickable fallback for areas without admin-1 or small countries */}
          <Geographies geography={geoUrl}>
            {({ geographies }) =>
              geographies.map((geo) => {
                const color = '#1a1a2e';
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    onClick={() => handleCountryClick(geo)}
                    style={{
                      default: { fill: color, stroke: '#0f3460', strokeWidth: 0.5, outline: 'none', cursor: 'pointer' },
                      hover: { fill: '#16213e', stroke: '#00d4ff', strokeWidth: 1, outline: 'none', cursor: 'pointer' },
                      pressed: { fill: '#0f3460', stroke: '#00d4ff', strokeWidth: 1, outline: 'none', cursor: 'pointer' },
                    }}
                  />
                );
              })
            }
          </Geographies>
          {/* Admin-1 layer - provinces, drawn on top, individually colored */}
          {admin1Data && (
          <Geographies geography={admin1Data}>
            {({ geographies }) =>
              geographies.map((geo, i) => {
                const color = getProvinceColor(geo);
                const adm1 = getGeoAdm1Code(geo);
                return (
                  <Geography
                    key={adm1 || geo.rsmKey || `admin1-${i}`}
                    geography={geo}
                    onClick={(e) => { e.stopPropagation(); handleAdmin1Click(geo); }}
                    style={{
                      default: {
                        fill: color,
                        stroke: '#5a8fd4',
                        strokeWidth: 0.12,
                        outline: 'none',
                        cursor: 'pointer',
                      },
                      hover: {
                        fill: '#16213e',
                        stroke: '#00d4ff',
                        strokeWidth: 0.3,
                        outline: 'none',
                        cursor: 'pointer',
                      },
                      pressed: {
                        fill: '#0f3460',
                        stroke: '#00d4ff',
                        strokeWidth: 0.3,
                        outline: 'none',
                        cursor: 'pointer',
                      },
                    }}
                  />
                );
              })
            }
          </Geographies>
          )}
        </ZoomableGroup>
      </ComposableMap>

      {/* Province details modal */}
      {selectedGeo && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: '#1a1a2e', padding: 32, borderRadius: 12, minWidth: 320, maxWidth: '90vw' }}>
            <h3 style={{ color: '#00d4ff', marginBottom: 16 }}>{selectedGeo.province || selectedGeo.country} ({selectedGeo.country})</h3>
            <div style={{ marginBottom: 12 }}>
              <strong>Country:</strong> {selectedGeo.country}
            </div>
            <div style={{ marginBottom: 12 }}>
              <strong>Status:</strong> {selectedGeo.record?.ownerId
                ? (selectedGeo.record.ownerId === user?.id ? 'Claimed by you' : 'Claimed by another player')
                : 'Unclaimed'}
            </div>
            {selectedGeo.record?.ownerId === user?.id && onOpenManageTerritory && selectedGeo.record?.id && (
              <button
                onClick={() => { onOpenManageTerritory(selectedGeo.record.id); setSelectedGeo(null); }}
                style={{ marginTop: 8, marginRight: 8, background: '#00d4ff', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}
              >
                Manage territory
              </button>
            )}
            {selectedGeo.record?.ownerId && selectedGeo.record.ownerId !== user?.id && onViewOtherTerritory && selectedGeo.record?.id && (
              <button
                onClick={() => { onViewOtherTerritory(selectedGeo.record.id); setSelectedGeo(null); }}
                style={{ marginTop: 8, marginRight: 8, background: '#666', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}
              >
                View territory
              </button>
            )}
            {!selectedGeo.record?.ownerId && user?.country && (() => {
              const credits = (user?.resources?.credits != null) ? user.resources.credits : 0;
              const canAfford = credits >= 500;
              return (
                <button
                  onClick={() => canAfford && handleClaimProvince()}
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
                    opacity: canAfford ? 1 : 0.6,
                  }}
                >
                  {canAfford ? 'Claim for 500 credits' : `Claim for 500 credits (you have ${credits})`}
                </button>
              );
            })()}
            <button
              onClick={() => setSelectedGeo(null)}
              style={{
                marginTop: 16,
                marginLeft: 12,
                background: '#666',
                color: '#fff',
                border: 'none',
                padding: '8px 16px',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* First-claim confirmation modal */}
      {showConfirm && pendingGeo && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: '#1a1a2e', padding: 32, borderRadius: 12, minWidth: 320 }}>
            <h2 style={{ color: '#00d4ff' }}>Claim {pendingGeo.province || 'a province'} in {pendingGeo.country}?</h2>
            <p>Are you sure you want to claim <b>{pendingGeo.province || 'a province'}</b> in <b>{pendingGeo.country}</b>?</p>
            {error && <div style={{ color: 'red', marginBottom: 8 }}>{error}</div>}
            <button onClick={handleConfirmCountry} style={{ marginRight: 12, background: '#00d4ff', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}>
              Yes, Claim
            </button>
            <button
              onClick={() => {
                setShowConfirm(false);
                setError(null);
                setPendingGeo(null);
              }}
              style={{ background: '#666', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Map Legend */}
      <div
        style={{
          position: 'absolute',
          bottom: 20,
          left: 20,
          background: 'rgba(22, 33, 62, 0.9)',
          padding: '12px 16px',
          borderRadius: '8px',
          border: '1px solid #0f3460',
          fontSize: '12px',
          color: '#e0e0e0',
          maxWidth: '200px',
        }}
      >
        <div style={{ marginBottom: '8px', fontWeight: 'bold', color: '#00d4ff' }}>Map Legend</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', background: '#444', borderRadius: '2px' }}></div>
            <span>Unclaimed</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', background: '#00d4ff', borderRadius: '2px' }}></div>
            <span>Your territories</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', background: '#cc3333', borderRadius: '2px' }}></div>
            <span>Other players</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default React.memo(WorldMap);
