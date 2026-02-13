import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore, useApiBaseUrl } from '../../stores/authStore';
import axios from 'axios';
import toast from 'react-hot-toast';

const NexusCore = () => {
  const apiBaseUrl = useApiBaseUrl();
  const { user, token, updateUser } = useAuthStore();
  const [nexusData, setNexusData] = useState({
    energy: 0,
    maxEnergy: 1000,
    level: 1,
    upgrades: [
      { id: 'energy_capacity', name: 'Energy Capacity', level: 3, maxLevel: 5, cost: 200 },
      { id: 'energy_regen', name: 'Energy Regeneration', level: 2, maxLevel: 5, cost: 150 },
      { id: 'influence_boost', name: 'Influence Boost', level: 1, maxLevel: 3, cost: 300 },
      { id: 'global_range', name: 'Global Range', level: 2, maxLevel: 4, cost: 250 }
    ]
  });

  const [activeEvents] = useState([
    { id: 1, name: 'Energy Surge', description: 'All territories receive +20% energy production', duration: '2h 15m', type: 'positive' },
    { id: 2, name: 'Resource Shortage', description: 'Material costs increased by 15%', duration: '45m', type: 'negative' }
  ]);

  const credits = (user && user.resources && user.resources.credits) != null ? user.resources.credits : 0;
  const energy = (user && user.resources && user.resources.energy) != null ? user.resources.energy : 0;
  const influence = (user && user.resources && user.resources.influence) != null ? user.resources.influence : 0;

  const fetchNexusCore = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await axios.get(`${apiBaseUrl}/game/nexus-core`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.success && data.nexusCore) {
        setNexusData(prev => ({
          ...prev,
          energy: data.nexusCore.energy ?? prev.energy,
          maxEnergy: data.nexusCore.maxEnergy ?? prev.maxEnergy,
          level: data.nexusCore.level ?? prev.level
        }));
      }
    } catch {
      // Keep local state on error
    }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    fetchNexusCore();
    const interval = setInterval(fetchNexusCore, 10000);
    return () => clearInterval(interval);
  }, [fetchNexusCore]);

  const handleUpgrade = async (upgradeId) => {
    const upgrade = nexusData.upgrades.find(u => u.id === upgradeId);
    if (!upgrade || upgrade.level >= upgrade.maxLevel) return;
    if (credits < upgrade.cost) {
      toast.error('Insufficient credits! Need ' + upgrade.cost + ', have ' + credits);
      return;
    }

    try {
      const response = await axios.post(`${apiBaseUrl}/game/nexus-upgrade`, {
        upgradeId
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        // Update local state
        setNexusData(prev => ({
          ...prev,
          upgrades: prev.upgrades.map(u => 
            u.id === upgradeId 
              ? { ...u, level: u.level + 1, cost: Math.floor(u.cost * 1.5) }
              : u
          )
        }));
        
        // Update user resources
        updateUser({ resources: response.data.resources });
        toast.success(`${upgrade.name} upgraded to level ${upgrade.level + 1}!`);
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to upgrade';
      toast.error(message);
      if (error.response?.data?.required && error.response?.data?.current) {
        const req = error.response.data.required;
        const curr = error.response.data.current;
        toast.error(`Need: ${req.credits} credits, ${req.influence || 0} influence | Have: ${curr.credits} credits, ${curr.influence || 0} influence`);
      }
    }
  };

  const handleEnergyAction = async (action) => {
    const amount = 50;
    
    if (action === 'donate') {
      if (!user?.resources?.energy || user.resources.energy < amount) {
        toast.error(`Insufficient energy! Need ${amount}, have ${user?.resources?.energy || 0}`);
        return;
      }
    }

    try {
      const response = await axios.post(`${apiBaseUrl}/game/nexus-energy-action`, {
        action,
        amount
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.data.success) {
        updateUser({ resources: response.data.resources });
        if (response.data.nexusCore) {
          setNexusData(prev => ({
            ...prev,
            energy: response.data.nexusCore.energy ?? prev.energy,
            maxEnergy: response.data.nexusCore.maxEnergy ?? prev.maxEnergy,
            level: response.data.nexusCore.level ?? prev.level
          }));
        }
        if (action === 'donate') {
          toast.success('Donated ' + amount + ' energy! Gained ' + Math.floor(amount / 10) + ' influence.');
        } else {
          toast.success('Extracted ' + amount + ' energy!');
        }
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to perform action';
      toast.error(message);
      if (error.response?.data?.required && error.response?.data?.current) {
        toast.error(`Need: ${error.response.data.required} | Have: ${error.response.data.current}`);
      }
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
      <div style={{ marginBottom: '20px' }}>
        <h4 style={{ color: '#ff6b60', margin: '0 0 16px 0', fontSize: '16px' }}>Nexus Core</h4>
        
        {/* Core Status */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Core Status</h5>
          <div style={{ background: '#16213e', padding: '12px', borderRadius: '6px', marginBottom: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>Level:</span>
              <span style={{ fontSize: '12px', color: '#ff6b60', fontWeight: 'bold' }}>{nexusData.level}</span>
            </div>
            <div style={{ marginBottom: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Energy:</span>
                <span style={{ fontSize: '12px', color: '#4ecdc4' }}>{nexusData.energy}/{nexusData.maxEnergy}</span>
              </div>
              <div style={{ 
                width: '100%', 
                height: '8px', 
                background: '#1a1a1a', 
                borderRadius: '4px',
                overflow: 'hidden'
              }}>
                <div style={{ 
                  width: `${((nexusData.energy || 0) / (nexusData.maxEnergy || 1)) * 100}%`, 
                  height: '100%', 
                  background: '#4ecdc4',
                  transition: 'width 0.3s ease'
                }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>Your influence:</span>
              <span style={{ fontSize: '12px', color: '#a259ff', fontWeight: 'bold' }}>{influence}</span>
            </div>
          </div>

          {/* Energy Actions */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <button
              onClick={() => handleEnergyAction('donate')}
              disabled={!user?.resources?.energy || user.resources.energy < 50}
              style={{
                background: '#4ecdc4',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                padding: '6px 12px',
                fontSize: '11px',
                cursor: 'pointer',
                flex: 1,
                opacity: (!user?.resources?.energy || user.resources.energy < 50) ? 0.5 : 1
              }}
            >
              Donate Energy (50)
            </button>
            <button
              onClick={() => handleEnergyAction('extract')}
              disabled={nexusData.energy < 50}
              style={{
                background: '#ffa726',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                padding: '6px 12px',
                fontSize: '11px',
                cursor: 'pointer',
                flex: 1,
                opacity: nexusData.energy < 50 ? 0.5 : 1
              }}
            >
              Extract Energy (50)
            </button>
          </div>
        </div>

        {/* Upgrades */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Core Upgrades</h5>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {nexusData.upgrades.map(upgrade => (
              <div key={upgrade.id} style={{ background: '#16213e', padding: '8px', borderRadius: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span style={{ fontSize: '12px', color: '#fff', fontWeight: 'bold' }}>{upgrade.name}</span>
                  <span style={{ fontSize: '11px', color: '#ccc' }}>Lv.{upgrade.level}/{upgrade.maxLevel}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', color: '#ccc' }}>Cost: {upgrade.cost} credits</span>
                  <button
                    onClick={() => handleUpgrade(upgrade.id)}
                    disabled={upgrade.level >= upgrade.maxLevel || credits < upgrade.cost}
                    style={{
                      background: (upgrade.level >= upgrade.maxLevel || credits < upgrade.cost) ? '#666' : '#ff6b60',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      fontSize: '10px',
                      cursor: (upgrade.level >= upgrade.maxLevel || credits < upgrade.cost) ? 'not-allowed' : 'pointer',
                      opacity: (upgrade.level >= upgrade.maxLevel || credits < upgrade.cost) ? 0.5 : 1
                    }}
                  >
                    {upgrade.level >= upgrade.maxLevel ? 'Maxed' : 'Upgrade'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Global Events */}
        <div>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Active Events</h5>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {activeEvents.map(event => (
              <div
                key={event.id}
                style={{
                  background: event.type === 'positive' ? '#1a2e1a' : '#2e1a1a',
                  border: `1px solid ${event.type === 'positive' ? '#4ecdc4' : '#ff6b60'}`,
                  padding: '8px',
                  borderRadius: '4px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span style={{ 
                    fontSize: '12px', 
                    color: event.type === 'positive' ? '#4ecdc4' : '#ff6b60',
                    fontWeight: 'bold'
                  }}>
                    {event.name}
                  </span>
                  <span style={{ fontSize: '10px', color: '#ccc' }}>{event.duration}</span>
                </div>
                <div style={{ fontSize: '11px', color: '#ccc', wordWrap: 'break-word' }}>
                  {event.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NexusCore; 