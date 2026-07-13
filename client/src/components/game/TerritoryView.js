import React, { useState, useEffect } from 'react';
import { useAuthStore, useApiBaseUrl } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import axios from 'axios';
import toast from 'react-hot-toast';

const TerritoryView = ({ provincesFromParent, initialSelectedId, readOnly, onBack, singleTerritoryId }) => {
  const apiBaseUrl = useApiBaseUrl();
  const { user, token, updateUser } = useAuthStore();
  const { provincesInvalidated, clearProvincesInvalidated } = useGameStore();
  const [ownedProvinces, setOwnedProvinces] = useState(provincesFromParent || []);
  const [selectedTerritoryId, setSelectedTerritoryId] = useState(initialSelectedId || null);
  const [singleTerritory, setSingleTerritory] = useState(null);
  const [loading, setLoading] = useState(!provincesFromParent && !singleTerritoryId);
  const [upkeepInfo, setUpkeepInfo] = useState(null);
  const [donateFood, setDonateFood] = useState('');
  const [donateTech, setDonateTech] = useState('');
  const [donateLoading, setDonateLoading] = useState(false);
  const [mandateLoading, setMandateLoading] = useState(false);

  const fetchProvinces = React.useCallback(async () => {
    if (!token) return;
    try {
      const response = await axios.get(`${apiBaseUrl}/game/my-provinces`, {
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

  const fetchUpkeep = React.useCallback(async () => {
    if (!token) return;
    try {
      const r = await axios.get(`${apiBaseUrl}/game/upkeep-info`, { headers: { Authorization: `Bearer ${token}` } });
      setUpkeepInfo(r.data);
    } catch (_) { setUpkeepInfo(null); }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    if (!readOnly && token && (selectedTerritoryId || singleTerritoryId)) fetchUpkeep();
  }, [readOnly, token, selectedTerritoryId, singleTerritoryId, fetchUpkeep]);

  useEffect(() => {
    if (singleTerritoryId && token) {
      setLoading(true);
      axios.get(`${apiBaseUrl}/game/territory/${singleTerritoryId}`, { headers: { Authorization: `Bearer ${token}` } })
        .then(res => { setSingleTerritory(res.data.territory); setLoading(false); })
        .catch(() => { setSingleTerritory(null); setLoading(false); });
      return;
    }
    if (provincesFromParent) {
      setOwnedProvinces(provincesFromParent);
      setSelectedTerritoryId(initialSelectedId || (provincesFromParent[0] && provincesFromParent[0].id) || null);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchProvinces();
  }, [singleTerritoryId, provincesFromParent, initialSelectedId, token, apiBaseUrl]);

  useEffect(() => {
    if (provincesFromParent || singleTerritoryId) return;
    if (!provincesInvalidated) return;
    clearProvincesInvalidated();
    fetchProvinces();
  }, [provincesInvalidated, clearProvincesInvalidated, fetchProvinces, provincesFromParent, singleTerritoryId]);

  useEffect(() => {
    if (token) fetchUpkeep();
  }, [token, fetchUpkeep, selectedTerritoryId, singleTerritoryId]);

  const territoryData = React.useMemo(() => {
    if (singleTerritory) {
      const t = singleTerritory;
      return {
        id: t.id,
        name: t.name,
        type: t.type,
        population: t.population?.total || 0,
        happiness: t.population?.happiness || 0,
        loyalty: t.population?.loyalty || 0,
        resources: t.resources || {},
        production: t.production || {},
        buildings: t.buildings || [],
        mandateAllianceId: t.mandateAllianceId ?? null
      };
    }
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
      buildings: t.buildings || [],
      mandateAllianceId: t.mandateAllianceId ?? null
    };
  }, [ownedProvinces, selectedTerritoryId, singleTerritory]);

  const availableBuildings = [
    { id: 'defense_tower', name: 'Defense Tower', cost: 500, lumber: 100, supplies: 50, type: 'military' },
    { id: 'factory', name: 'Factory', cost: 300, lumber: 80, supplies: 40, type: 'economic' },
    { id: 'hospital', name: 'Hospital', cost: 400, lumber: 60, supplies: 30, type: 'civilian' },
    { id: 'research_lab', name: 'Research Lab', cost: 600, lumber: 120, supplies: 80, type: 'technology' },
    { id: 'farm', name: 'Farm', cost: 250, lumber: 40, supplies: 20, type: 'economic' },
    { id: 'power_plant', name: 'Power Plant', cost: 800, lumber: 150, supplies: 100, type: 'economic' },
    { id: 'trading_post', name: 'Trading Post', cost: 350, lumber: 50, supplies: 25, type: 'economic' },
    { id: 'barracks', name: 'Barracks', cost: 450, lumber: 100, supplies: 50, type: 'military' }
  ];

  const handleBuild = async (buildingId) => {
    if (!territoryData) return;

    const building = availableBuildings.find(b => b.id === buildingId);
    if (!building) return;

    const credits = (user && user.resources && user.resources.credits) != null ? user.resources.credits : 0;
    const lumber = (user && user.resources && user.resources.lumber) != null ? user.resources.lumber : 0;
    const energy = (user && user.resources && user.resources.energy) != null ? user.resources.energy : 0;
    if (credits < building.cost) {
      toast.error('Insufficient credits! Need ' + building.cost + ', have ' + credits);
      return;
    }
    if (lumber < (building.lumber || 0)) {
      toast.error('Insufficient lumber! Need ' + (building.lumber || 0) + ', have ' + lumber);
      return;
    }
    if (energy < building.energy) {
      toast.error('Insufficient energy! Need ' + building.energy + ', have ' + energy);
      return;
    }

    try {
      const response = await axios.post(`${apiBaseUrl}/game/build-building`, {
        territoryId: territoryData.id,
        buildingType: buildingId
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        updateUser({ resources: response.data.resources, ...(response.data.achievements && { achievements: response.data.achievements }) });
        if (response.data.newAchievement) {
          const { useGameStore } = await import('../../stores/gameStore');
          useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: response.data.newAchievement.name, achievement: response.data.newAchievement });
          toast.success(`Achievement: ${response.data.newAchievement.name}`, { icon: '🏆', duration: 5000 });
        }
        await fetchProvinces();
        toast.success(building.name + ' built successfully!');
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to build';
      toast.error(message);
      if (error.response?.data?.required && error.response?.data?.current) {
        const req = error.response.data.required;
        const curr = error.response.data.current;
        toast.error(`Need: ${req.credits} credits, ${req.lumber || 0} lumber, ${req.supplies || 0} supplies | Have: ${curr.credits} credits, ${curr.lumber || 0} lumber, ${curr.supplies || 0} supplies`);
      }
    }
  };

  const handleUpgrade = async (buildingIndex) => {
    if (!territoryData || !territoryData.buildings[buildingIndex]) return;

    const building = territoryData.buildings[buildingIndex];
    const upgradeCost = {
      credits: 200 * building.level,
      lumber: 50 * building.level,
      supplies: 25 * building.level
    };
    const credits = (user && user.resources && user.resources.credits) != null ? user.resources.credits : 0;
    const lumber = (user && user.resources && user.resources.lumber) != null ? user.resources.lumber : 0;
    const supplies = (user && user.resources && user.resources.supplies) != null ? user.resources.supplies : 0;
    if (credits < upgradeCost.credits) {
      toast.error('Insufficient credits! Need ' + upgradeCost.credits + ', have ' + credits);
      return;
    }
    if (lumber < upgradeCost.lumber) {
      toast.error('Insufficient lumber! Need ' + upgradeCost.lumber + ', have ' + lumber);
      return;
    }
    if (supplies < upgradeCost.supplies) {
      toast.error('Insufficient supplies! Need ' + upgradeCost.supplies + ', have ' + supplies);
      return;
    }

    try {
        const response = await axios.post(`${apiBaseUrl}/game/upgrade-building`, {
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
        toast.error(`Need: ${req.credits} credits, ${req.lumber || 0} lumber, ${req.energy} energy | Have: ${curr.credits} credits, ${curr.lumber || 0} lumber, ${curr.energy} energy`);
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
        {(onBack || readOnly) && (
          <button onClick={onBack} style={{ marginBottom: 12, padding: '6px 12px', background: '#444', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>
            ← Back
          </button>
        )}
        <h4 style={{ color: '#00d4ff', margin: '0 0 16px 0', fontSize: '16px' }}>{readOnly ? 'Territory (view only)' : 'Territory View'}</h4>

        {/* Territory selector — only when not readOnly and multiple */}
        {!readOnly && !singleTerritoryId && ownedProvinces.length > 1 && (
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
            <div style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>Name: </span>
              <span style={{ fontSize: '12px', color: '#00d4ff', fontWeight: 'bold' }}>{territoryData.name}</span>
              {territoryData.mandateAllianceId && (
                <span style={{ fontSize: '10px', background: '#0f3460', color: '#4ecdc4', padding: '2px 8px', borderRadius: 4 }}>Alliance mandate</span>
              )}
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
            {upkeepInfo?.perTerritory && (() => {
              const pt = upkeepInfo.perTerritory.find(p => p.territoryId === territoryData.id);
              return pt ? (
                <div style={{ fontSize: '11px', color: '#4ecdc4', marginTop: 8 }}>
                  Energy maintenance: {pt.energyPerDay} /day (higher happiness/loyalty = lower cost, more production)
                </div>
              ) : null;
            })()}
          </div>
        </div>

        {/* Donate food/tech to boost happiness & loyalty (only when managing own territory) */}
        {!readOnly && !singleTerritoryId && territoryData && (
          <div style={{ marginBottom: '20px' }}>
            <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Support territory</h5>
            <p style={{ fontSize: '11px', color: '#888', margin: '0 0 8px 0' }}>Give food or technology to this territory to slightly increase happiness (food) and loyalty (tech).</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="number"
                min="0"
                placeholder="Food"
                value={donateFood}
                onChange={(e) => setDonateFood(e.target.value)}
                style={{ width: 70, background: '#16213e', border: '1px solid #0f3460', borderRadius: 4, padding: '6px 8px', color: '#fff', fontSize: 12 }}
              />
              <input
                type="number"
                min="0"
                placeholder="Tech"
                value={donateTech}
                onChange={(e) => setDonateTech(e.target.value)}
                style={{ width: 70, background: '#16213e', border: '1px solid #0f3460', borderRadius: 4, padding: '6px 8px', color: '#fff', fontSize: 12 }}
              />
              <button
                disabled={donateLoading || ((!donateFood || parseInt(donateFood, 10) <= 0) && (!donateTech || parseInt(donateTech, 10) <= 0))}
                onClick={async () => {
                  const food = Math.max(0, parseInt(donateFood, 10) || 0);
                  const tech = Math.max(0, parseInt(donateTech, 10) || 0);
                  if (food <= 0 && tech <= 0) return;
                  setDonateLoading(true);
                  try {
                    const res = await axios.post(`${apiBaseUrl}/game/territory-donate`, { territoryId: territoryData.id, food, technology: tech }, { headers: { Authorization: `Bearer ${token}` } });
                    if (res.data.success) {
                      updateUser({ resources: res.data.resources });
                      if (res.data.territory?.population) {
                        const list = ownedProvinces.map(p => p.id === territoryData.id ? { ...p, population: res.data.territory.population } : p);
                        setOwnedProvinces(list);
                      }
                      setDonateFood(''); setDonateTech('');
                      toast.success('Donated! Happiness and loyalty updated.');
                    }
                  } catch (err) {
                    toast.error(err.response?.data?.message || 'Donate failed');
                  } finally {
                    setDonateLoading(false);
                  }
                }}
                style={{ background: '#00d4ff', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}
              >
                {donateLoading ? '...' : 'Donate'}
              </button>
            </div>
          </div>
        )}

        {/* Mandate: share territory output with alliance (only when managing own territory and in alliance) */}
        {!readOnly && !singleTerritoryId && territoryData && user?.allianceId && (
          <div style={{ marginBottom: '20px' }}>
            <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Alliance mandate</h5>
            <p style={{ fontSize: '11px', color: '#888', margin: '0 0 8px 0' }}>
              {territoryData.mandateAllianceId
                ? 'This territory is shared with your alliance. When you gather, 15% of its output is split equally among all members.'
                : 'Designate this territory as an alliance mandate so a small share of its gathered output goes to each alliance member (scaled by member count).'}
            </p>
            <button
              disabled={mandateLoading}
              onClick={async () => {
                const set = !territoryData.mandateAllianceId;
                setMandateLoading(true);
                try {
                  const res = await axios.post(
                    `${apiBaseUrl}/game/territory/${territoryData.id}/set-mandate`,
                    { set },
                    { headers: { Authorization: `Bearer ${token}` } }
                  );
                  if (res.data.territory) {
                    const list = ownedProvinces.map(p => p.id === territoryData.id ? { ...p, mandateAllianceId: res.data.territory.mandateAllianceId } : p);
                    setOwnedProvinces(list);
                  }
                  toast.success(res.data.message || (set ? 'Territory set as mandate' : 'Mandate removed'));
                } catch (err) {
                  toast.error(err.response?.data?.message || 'Failed to update mandate');
                } finally {
                  setMandateLoading(false);
                }
              }}
              style={{
                background: territoryData.mandateAllianceId ? '#555' : '#0f3460',
                color: '#fff',
                border: '1px solid #00d4ff',
                borderRadius: 4,
                padding: '6px 12px',
                fontSize: 12,
                cursor: mandateLoading ? 'not-allowed' : 'pointer'
              }}
            >
              {mandateLoading ? '...' : territoryData.mandateAllianceId ? 'Remove mandate' : 'Designate as alliance mandate'}
            </button>
          </div>
        )}

        {/* Territory storage (not your spending pool) */}
        {territoryData.resources && Object.keys(territoryData.resources).length > 0 && (
          <div style={{ marginBottom: '20px' }}>
            <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Territory storage & production</h5>
            <p style={{ fontSize: '11px', color: '#888', margin: '0 0 8px 0' }}>Buildings cost from your inventory (bottom left).</p>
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
                      const ul = 50 * (building.level || 1);
                      const us = 25 * (building.level || 1);
                      const cr = (user && user.resources && user.resources.credits) != null ? user.resources.credits : 0;
                      const lu = (user && user.resources && user.resources.lumber) != null ? user.resources.lumber : 0;
                      const su = (user && user.resources && user.resources.supplies) != null ? user.resources.supplies : 0;
                      const canUp = cr >= uc && lu >= ul && su >= us;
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
                          Upgrade ({200 * (building.level || 1)}💰, {50 * (building.level || 1)}🪵, {25 * (building.level || 1)} supplies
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
              const lumber = (user && user.resources && user.resources.lumber) != null ? user.resources.lumber : 0;
              const supplies = (user && user.resources && user.resources.supplies) != null ? user.resources.supplies : 0;
              const canAfford = credits >= building.cost && lumber >= (building.lumber || 0) && supplies >= (building.supplies || 0);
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
                    Cost: {building.cost} credits, {building.lumber || 0} lumber, {building.supplies || 0} supplies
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