import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';

const NexusCore = () => {
  const { user } = useAuthStore();
  const [nexusData, setNexusData] = useState({
    energy: 750,
    maxEnergy: 1000,
    influence: 150,
    level: 3,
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

  const handleUpgrade = (upgradeId) => {
    const upgrade = nexusData.upgrades.find(u => u.id === upgradeId);
    if (upgrade && upgrade.level < upgrade.maxLevel && user?.resources?.credits >= upgrade.cost) {
      setNexusData(prev => ({
        ...prev,
        upgrades: prev.upgrades.map(u => 
          u.id === upgradeId 
            ? { ...u, level: u.level + 1, cost: Math.floor(u.cost * 1.5) }
            : u
        )
      }));
      // You could add a toast notification here
    }
  };

  const handleEnergyAction = (action) => {
    if (action === 'donate' && user?.resources?.energy >= 50) {
      setNexusData(prev => ({
        ...prev,
        energy: Math.min(prev.energy + 50, prev.maxEnergy),
        influence: prev.influence + 5
      }));
    } else if (action === 'extract' && nexusData.energy >= 50) {
      setNexusData(prev => ({
        ...prev,
        energy: prev.energy - 50
      }));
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
                  width: `${(nexusData.energy / nexusData.maxEnergy) * 100}%`, 
                  height: '100%', 
                  background: '#4ecdc4',
                  transition: 'width 0.3s ease'
                }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>Influence:</span>
              <span style={{ fontSize: '12px', color: '#a259ff', fontWeight: 'bold' }}>{nexusData.influence}</span>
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
                    disabled={upgrade.level >= upgrade.maxLevel || !user?.resources?.credits || user.resources.credits < upgrade.cost}
                    style={{
                      background: upgrade.level >= upgrade.maxLevel ? '#666' : '#ff6b60',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      fontSize: '10px',
                      cursor: 'pointer',
                      opacity: (upgrade.level >= upgrade.maxLevel || !user?.resources?.credits || user.resources.credits < upgrade.cost) ? 0.5 : 1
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