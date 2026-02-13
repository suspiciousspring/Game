import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import axios from 'axios';
import toast from 'react-hot-toast';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const TerritoryView = () => {
  const { user, token, updateUser } = useAuthStore();
  const { provincesInvalidated, clearProvincesInvalidated } = useGameStore();
  const [ownedProvinces, setOwnedProvinces] = useState([]);
  const [selectedTerritoryId, setSelectedTerritoryId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedBuilding, setSelectedBuilding] = useState(null);

  const fetchProvinces = React.useCallback(async () => {
    if (!token) return;
    try {
      const response = await axios.get(`${API_BASE_URL}/game/my-provinces`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const list = response.data.provinces || [];
      setOwnedProvinces(list);
      setSelectedTerritoryId(prev => {
        if (list.length === 0) return null;
        if (prev && list.some(p => p.id === prev)) return prev;
        const preferred = list.find(t => t.id === user?.currentTerritoryId) || list[0];
        return preferred.id;
      });
    } catch (error) {
      console.error('Failed to fetch territories:', error);
      setOwnedProvinces([]);
    } finally {
      setLoading(false);
    }
  }, [token, user?.currentTerritoryId]);

  useEffect(() => {
    setLoading(true);
    fetchProvinces();
  }, [fetchProvinces]);

  useEffect(() => {
    if (!provincesInvalidated) return;
    clearProvincesInvalidated();
    fetchProvinces();
  }, [provincesInvalidated, clearProvincesInvalidated, fetchProvinces]);

  const territoryData = React.useMemo(() => {
    if (!selectedTerritoryId || ownedProvinces.length === 0) return null;
    const t = ownedProvinces.find(p => p.id === selectedTerritoryId) || ownedProvinces[0];
    return {
      id: t.id,
      name: t.name,
      type: t.type,
      population: t.population?.total || 0,
      happiness: t.population?.happiness || 0,
      loyalty: t.population?.loyalty || 0,
      resources: t.resources || {},
      production: t.production || {},
      buildings: t.buildings || []
    };
  }, [ownedProvinces, selectedTerritoryId]);

  const availableBuildings = [
    { id: 'defense_tower', name: 'Defense Tower', cost: 500, materials: 100, energy: 50, type: 'military' },
    { id: 'factory', name: 'Factory', cost: 300, materials: 80, energy: 40, type: 'economic' },
    { id: 'hospital', name: 'Hospital', cost: 400, materials: 60, energy: 30, type: 'civilian' },
    { id: 'research_lab', name: 'Research Lab', cost: 600, materials: 120, energy: 80, type: 'technology' },
    { id: 'farm', name: 'Farm', cost: 250, materials: 40, energy: 20, type: 'economic' },
    { id: 'power_plant', name: 'Power Plant', cost: 800, materials: 150, energy: 100, type: 'economic' },
    { id: 'trading_post', name: 'Trading Post', cost: 350, materials: 50, energy: 25, type: 'economic' },
    { id: 'barracks', name: 'Barracks', cost: 450, materials: 100, energy: 50, type: 'military' }
  ];

  const handleBuild = async (buildingId) => {
    if (!territoryData) return;

    const building = availableBuildings.find(b => b.id === buildingId);
    if (!building) return;

    const credits = (user && user.resources && user.resources.credits) != null ? user.resources.credits : 0;
    const materials = (user && user.resources && user.resources.materials) != null ? user.resources.materials : 0;
    const energy = (user && user.resources && user.resources.energy) != null ? user.resources.energy : 0;
    if (credits < building.cost) {
      toast.error('Insufficient credits! Need ' + building.cost + ', have ' + credits);
      return;
    }
    if (materials < building.materials) {
      toast.error('Insufficient materials! Need ' + building.materials + ', have ' + materials);
      return;
    }
    if (energy < building.energy) {
      toast.error('Insufficient energy! Need ' + building.energy + ', have ' + energy);
      return;
    }

    try {
      const response = await axios.post(`${API_BASE_URL}/game/build-building`, {
        territoryId: territoryData.id,
        buildingType: buildingId
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        updateUser({ resources: response.data.resources });
        await fetchProvinces();
        toast.success(building.name + ' built successfully!');
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to build';
      toast.error(message);
      if (error.response?.data?.required && error.response?.data?.current) {
        const req = error.response.data.required;
        const curr = error.response.data.current;
        toast.error(`Need: ${req.credits} credits, ${req.materials} materials, ${req.energy} energy | Have: ${curr.credits} credits, ${curr.materials} materials, ${curr.energy} energy`);
      }
    }
  };

  const handleUpgrade = async (buildingIndex) => {
    if (!territoryData || !territoryData.buildings[buildingIndex]) return;

    const building = territoryData.buildings[buildingIndex];
    const upgradeCost = {
      credits: 200 * building.level,
      materials: 50 * building.level,
      energy: 25 * building.level
    };
    const credits = (user && user.resources && user.resources.credits) != null ? user.resources.credits : 0;
    const materials = (user && user.resources && user.resources.materials) != null ? user.resources.materials : 0;
    const energy = (user && user.resources && user.resources.energy) != null ? user.resources.energy : 0;
    if (credits < upgradeCost.credits) {
      toast.error('Insufficient credits! Need ' + upgradeCost.credits + ', have ' + credits);
      return;
    }
    if (materials < upgradeCost.materials) {
      toast.error('Insufficient materials! Need ' + upgradeCost.materials + ', have ' + materials);
      return;
    }
    if (energy < upgradeCost.energy) {
      toast.error('Insufficient energy! Need ' + upgradeCost.energy + ', have ' + energy);
      return;
    }

    try {
      const response = await axios.post(`${API_BASE_URL}/game/upgrade-building`, {
        territoryId: territoryData.id,
        buildingIndex
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        updateUser({ resources: response.data.resources });
        await fetchProvinces();
        toast.success('Building upgraded to level ' + response.data.building.level + '!');
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to upgrade';
      toast.error(message);
      if (error.response?.data?.required && error.response?.data?.current) {
        const req = error.response.data.required;
        const curr = error.response.data.current;
        toast.error(`Need: ${req.credits} credits, ${req.materials} materials, ${req.energy} energy | Have: ${curr.credits} credits, ${curr.materials} materials, ${curr.energy} energy`);
      }
    }
  };

  const getBuildingIcon = (type) => {
    const icons = {
      military: '⚔️',
      economic: '💰',
      civilian: '🏠',
      technology: '🔬'
    };
    return icons[type] || '🏢';
  };

  if (loading) {
    return (
      <div style={{ padding: '16px', textAlign: 'center', color: '#00d4ff' }}>
        Loading territory...
      </div>
    );
  }

  if (!loading && ownedProvinces.length === 0) {
    return (
      <div style={{ padding: '16px', textAlign: 'center', color: '#ff4444' }}>
        No territories yet. Claim a country on the map first!
      </div>
    );
  }

  if (!territoryData) {
    return (
      <div style={{ padding: '16px', textAlign: 'center', color: '#888' }}>
        Loading…
      </div>
    );
  }

  return (
    <div style={{ 
      padding: '16px', 
      height: '100%',
      overflowY: 'auto',
      width: '100%',
      boxSizing: 'border-box',
      overflowX: 'hidden'
    }}>
      <div style={{ marginBottom: '20px' }}>
        <h4 style={{ color: '#00d4ff', margin: '0 0 16px 0', fontSize: '16px' }}>Territory View</h4>

        {/* Territory selector — access all owned territories */}
        {ownedProvinces.length > 1 && (
          <div style={{ marginBottom: '16px' }}>
            <label style={{ fontSize: '12px', color: '#aaa', display: 'block', marginBottom: '6px' }}>Select territory</label>
            <select
              value={selectedTerritoryId || ''}
              onChange={(e) => setSelectedTerritoryId(Number(e.target.value))}
              style={{
                width: '100%',
                background: '#16213e',
                border: '1px solid #0f3460',
                borderRadius: '6px',
                padding: '8px 10px',
                color: '#fff',
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              {ownedProvinces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.countryName ? `(${p.countryName})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Territory Overview */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Territory Overview</h5>
          <div style={{ background: '#16213e', padding: '12px', borderRadius: '6px', marginBottom: '12px' }}>
            <div style={{ marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>Name: </span>
              <span style={{ fontSize: '12px', color: '#00d4ff', fontWeight: 'bold' }}>{territoryData.name}</span>
            </div>
            <div style={{ marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>Type: </span>
              <span style={{ fontSize: '12px', color: '#fff' }}>{territoryData.type?.charAt(0).toUpperCase() + territoryData.type?.slice(1) || 'Unknown'}</span>
            </div>
            <div style={{ marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>Population: </span>
              <span style={{ fontSize: '12px', color: '#4ecdc4' }}>{Math.floor(territoryData.population || 0).toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', gap: '16px' }}>
              <div>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Happiness: </span>
                <span style={{ fontSize: '12px', color: '#8bc34a' }}>{territoryData.happiness || 0}%</span>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Loyalty: </span>
                <span style={{ fontSize: '12px', color: '#ffa726' }}>{territoryData.loyalty || 0}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Territory storage (not your spending pool) */}
        {territoryData.resources && Object.keys(territoryData.resources).length > 0 && (
          <div style={{ marginBottom: '20px' }}>
            <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Territory storage & production</h5>
            <p style={{ fontSize: '11px', color: '#888', margin: '0 0 8px 0' }}>Buildings cost from your inventory (top bar).</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {Object.entries(territoryData.resources).map(([resource, amount]) => (
                <div key={resource} style={{ background: '#16213e', padding: '8px', borderRadius: '4px', textAlign: 'center' }}>
                  <div style={{ fontSize: '14px', color: '#4ecdc4', fontWeight: 'bold' }}>{Math.floor(amount || 0).toLocaleString()}</div>
                  <div style={{ fontSize: '10px', color: '#ccc' }}>{resource.charAt(0).toUpperCase() + resource.slice(1)}</div>
                  {territoryData.production && territoryData.production[resource] && (
                    <div style={{ fontSize: '9px', color: '#666' }}>+{Math.floor(territoryData.production[resource])}/hr</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Buildings */}
        {territoryData.buildings && territoryData.buildings.length > 0 && (
          <div style={{ marginBottom: '20px' }}>
            <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Buildings</h5>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {territoryData.buildings.map((building, index) => (
                <div key={index} style={{ background: '#16213e', padding: '8px', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '14px' }}>{getBuildingIcon(building.type)}</span>
                      <span style={{ fontSize: '12px', color: '#fff', fontWeight: 'bold' }}>{building.type?.charAt(0).toUpperCase() + building.type?.slice(1) || 'Building'}</span>
                    </div>
                    <span style={{ fontSize: '11px', color: '#ccc' }}>Lv.{building.level || 1}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: '#ccc' }}>Efficiency: {building.efficiency || 100}%</span>
                    {(() => {
                      const uc = 200 * (building.level || 1);
                      const um = 50 * (building.level || 1);
                      const ue = 25 * (building.level || 1);
                      const cr = (user && user.resources && user.resources.credits) != null ? user.resources.credits : 0;
                      const ma = (user && user.resources && user.resources.materials) != null ? user.resources.materials : 0;
                      const en = (user && user.resources && user.resources.energy) != null ? user.resources.energy : 0;
                      const canUp = cr >= uc && ma >= um && en >= ue;
                      return (
                        <button
                          onClick={() => handleUpgrade(index)}
                          disabled={!canUp}
                          style={{
                            background: canUp ? '#00d4ff' : '#666',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '4px',
                            padding: '4px 8px',
                            fontSize: '10px',
                            cursor: canUp ? 'pointer' : 'not-allowed',
                            opacity: canUp ? 1 : 0.5
                          }}
                        >
                          Upgrade ({200 * (building.level || 1)}💰, {50 * (building.level || 1)}🔧, {25 * (building.level || 1)}⚡)
                        </button>
                      );
                    })()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Available Buildings */}
        <div>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Available Buildings</h5>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {availableBuildings.map(building => {
              const credits = (user && user.resources && user.resources.credits) != null ? user.resources.credits : 0;
              const materials = (user && user.resources && user.resources.materials) != null ? user.resources.materials : 0;
              const energy = (user && user.resources && user.resources.energy) != null ? user.resources.energy : 0;
              const canAfford = credits >= building.cost && materials >= building.materials && energy >= building.energy;
              return (
                <div key={building.id} style={{ background: '#16213e', padding: '8px', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '14px' }}>{getBuildingIcon(building.type)}</span>
                      <span style={{ fontSize: '12px', color: '#fff', fontWeight: 'bold' }}>{building.name}</span>
                    </div>
                    <span style={{ fontSize: '11px', color: '#ccc' }}>{building.cost}💰</span>
                  </div>
                  <div style={{ fontSize: '10px', color: '#999', marginBottom: '4px' }}>
                    Cost: {building.cost} credits, {building.materials} materials, {building.energy} energy
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: '#ccc' }}>{building.type.charAt(0).toUpperCase() + building.type.slice(1)}</span>
                    <button
                      onClick={() => handleBuild(building.id)}
                      disabled={!canAfford}
                      style={{
                        background: canAfford ? '#00d4ff' : '#666',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '4px 8px',
                        fontSize: '10px',
                        cursor: canAfford ? 'pointer' : 'not-allowed',
                        opacity: canAfford ? 1 : 0.5
                      }}
                    >
                      Build
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TerritoryView; 