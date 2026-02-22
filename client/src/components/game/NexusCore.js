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
    level: 1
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
          energy: data.nexusCore.energy != null ? data.nexusCore.energy : prev.energy,
          maxEnergy: data.nexusCore.maxEnergy != null ? data.nexusCore.maxEnergy : prev.maxEnergy,
          level: data.nexusCore.level != null ? data.nexusCore.level : prev.level
        }));
      }
    } catch {
      // Keep local state on error
    }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    fetchNexusCore();
    const intervalMs = 15000;
    let intervalId = setInterval(fetchNexusCore, intervalMs);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearInterval(intervalId);
        intervalId = null;
      } else {
        if (!intervalId) {
          fetchNexusCore();
          intervalId = setInterval(fetchNexusCore, intervalMs);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchNexusCore]);

  const essence = (user && user.resources && user.resources.essence) != null ? user.resources.essence : 0;
  const lumber = (user && user.resources && user.resources.lumber) != null ? user.resources.lumber : 0;
  const supplies = (user && user.resources && user.resources.supplies) != null ? user.resources.supplies : 0;

  const coreLevel = nexusData.level || 1;
  const maxCoreLevel = 20;
  const levelUpCost = {
    essence: 15 * coreLevel,
    lumber: 25 * coreLevel,
    supplies: 20 * coreLevel
  };
  const canAffordLevelUp = coreLevel < maxCoreLevel &&
    essence >= levelUpCost.essence && lumber >= levelUpCost.lumber && supplies >= levelUpCost.supplies;

  const handleCoreLevelUp = async () => {
    if (coreLevel >= maxCoreLevel || !canAffordLevelUp) return;
    try {
      const response = await axios.post(`${apiBaseUrl}/game/core-level-up`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.data.success) {
        setNexusData(prev => ({
          ...prev,
          level: (response.data.nexusCore && response.data.nexusCore.level) != null ? response.data.nexusCore.level : prev.level + 1,
          maxEnergy: (response.data.nexusCore && response.data.nexusCore.maxEnergy) != null ? response.data.nexusCore.maxEnergy : prev.maxEnergy,
          energy: (response.data.nexusCore && response.data.nexusCore.energy) != null ? response.data.nexusCore.energy : prev.energy
        }));
        updateUser({ resources: response.data.resources, level: response.data.level != null ? response.data.level : response.data.nexusCore && response.data.nexusCore.level });
        if (response.data.newAchievement) {
          const { useGameStore } = await import('../../stores/gameStore');
          useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: response.data.newAchievement.name, achievement: response.data.newAchievement });
          toast.success('Achievement: ' + response.data.newAchievement.name, { icon: '🏆', duration: 5000 });
        }
        toast.success('Core leveled up to ' + (response.data.nexusCore && response.data.nexusCore.level ? response.data.nexusCore.level : coreLevel + 1) + '! Player level = Core level.');
      }
    } catch (error) {
      const message = error.response && error.response.data && error.response.data.message ? error.response.data.message : 'Failed to upgrade core';
      toast.error(message);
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
        updateUser({ resources: response.data.resources, ...(response.data.achievements && { achievements: response.data.achievements }) });
        if (response.data.nexusCore) {
          setNexusData(prev => ({
            ...prev,
            energy: response.data.nexusCore.energy != null ? response.data.nexusCore.energy : prev.energy,
            maxEnergy: response.data.nexusCore.maxEnergy != null ? response.data.nexusCore.maxEnergy : prev.maxEnergy,
            level: response.data.nexusCore.level != null ? response.data.nexusCore.level : prev.level
          }));
        }
        if (response.data.newAchievement) {
          const { useGameStore } = await import('../../stores/gameStore');
          useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: response.data.newAchievement.name, achievement: response.data.newAchievement });
          toast.success(`Achievement: ${response.data.newAchievement.name}`, { icon: '🏆', duration: 5000 });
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
        <h4 style={{ color: '#ff6b60', margin: '0 0 16px 0', fontSize: '16px' }}>Core</h4>
        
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

        {/* Single Core Level upgrade — Core level = Player level */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Upgrade Core Level</h5>
          <p style={{ fontSize: '11px', color: '#888', margin: '0 0 8px 0' }}>Core level is your player level. Higher level = more core energy capacity. Cost increases each level.</p>
          <div style={{ background: '#16213e', padding: '12px', borderRadius: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#fff', fontWeight: 'bold' }}>Core Level</span>
              <span style={{ fontSize: '12px', color: '#ff6b60' }}>{coreLevel}{maxCoreLevel > 0 ? ` / ${maxCoreLevel}` : ''}</span>
            </div>
            <div style={{ fontSize: '11px', color: '#ccc', marginBottom: '8px' }}>
              Next level cost: {levelUpCost.essence} essence, {levelUpCost.lumber} lumber, {levelUpCost.supplies} supplies
            </div>
            <button
              onClick={handleCoreLevelUp}
              disabled={coreLevel >= maxCoreLevel || !canAffordLevelUp}
              style={{
                width: '100%',
                background: (coreLevel >= maxCoreLevel || !canAffordLevelUp) ? '#666' : '#ff6b60',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                padding: '8px 12px',
                fontSize: '12px',
                cursor: (coreLevel >= maxCoreLevel || !canAffordLevelUp) ? 'not-allowed' : 'pointer',
                opacity: (coreLevel >= maxCoreLevel || !canAffordLevelUp) ? 0.5 : 1
              }}
            >
              {coreLevel >= maxCoreLevel ? 'Max level' : 'Upgrade Core Level'}
            </button>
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