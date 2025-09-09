import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';

const TerritoryView = () => {
  const { user } = useAuthStore();
  const [territoryData, setTerritoryData] = useState({
    name: 'Nexus City',
    type: 'urban',
    population: 12500,
    happiness: 75,
    loyalty: 80,
    resources: {
      credits: 2500,
      energy: 800,
      materials: 450,
      food: 1200
    },
    production: {
      credits: 25,
      energy: 15,
      materials: 8,
      food: 12
    },
    buildings: [
      { id: 1, name: 'Command Center', level: 3, type: 'military', efficiency: 85 },
      { id: 2, name: 'Resource Hub', level: 2, type: 'economic', efficiency: 70 },
      { id: 3, name: 'Housing Complex', level: 4, type: 'civilian', efficiency: 90 }
    ],
    availableBuildings: [
      { id: 'defense_tower', name: 'Defense Tower', cost: 500, type: 'military' },
      { id: 'factory', name: 'Factory', cost: 300, type: 'economic' },
      { id: 'hospital', name: 'Hospital', cost: 400, type: 'civilian' },
      { id: 'research_lab', name: 'Research Lab', cost: 600, type: 'technology' }
    ]
  });

  const [selectedBuilding, setSelectedBuilding] = useState(null);

  const handleBuild = (buildingId) => {
    const building = territoryData.availableBuildings.find(b => b.id === buildingId);
    if (building && user?.resources?.credits >= building.cost) {
      const newBuilding = {
        id: Date.now(),
        name: building.name,
        level: 1,
        type: building.type,
        efficiency: 100
      };
      
      setTerritoryData(prev => ({
        ...prev,
        buildings: [...prev.buildings, newBuilding]
      }));
      // You could add a toast notification here
    }
  };

  const handleUpgrade = (buildingId) => {
    setTerritoryData(prev => ({
      ...prev,
      buildings: prev.buildings.map(b => 
        b.id === buildingId 
          ? { ...b, level: b.level + 1, efficiency: Math.min(b.efficiency + 5, 100) }
          : b
      )
    }));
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
              <span style={{ fontSize: '12px', color: '#fff' }}>{territoryData.type.charAt(0).toUpperCase() + territoryData.type.slice(1)}</span>
            </div>
            <div style={{ marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>Population: </span>
              <span style={{ fontSize: '12px', color: '#4ecdc4' }}>{territoryData.population.toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', gap: '16px' }}>
              <div>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Happiness: </span>
                <span style={{ fontSize: '12px', color: '#8bc34a' }}>{territoryData.happiness}%</span>
              </div>
              <div>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Loyalty: </span>
                <span style={{ fontSize: '12px', color: '#ffa726' }}>{territoryData.loyalty}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Resources */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Resources & Production</h5>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {Object.entries(territoryData.resources).map(([resource, amount]) => (
              <div key={resource} style={{ background: '#16213e', padding: '8px', borderRadius: '4px', textAlign: 'center' }}>
                <div style={{ fontSize: '14px', color: '#4ecdc4', fontWeight: 'bold' }}>{amount}</div>
                <div style={{ fontSize: '10px', color: '#ccc' }}>{resource.charAt(0).toUpperCase() + resource.slice(1)}</div>
                <div style={{ fontSize: '9px', color: '#666' }}>+{territoryData.production[resource]}/hr</div>
              </div>
            ))}
          </div>
        </div>

        {/* Buildings */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Buildings</h5>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {territoryData.buildings.map(building => (
              <div key={building.id} style={{ background: '#16213e', padding: '8px', borderRadius: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>{getBuildingIcon(building.type)}</span>
                    <span style={{ fontSize: '12px', color: '#fff', fontWeight: 'bold' }}>{building.name}</span>
                  </div>
                  <span style={{ fontSize: '11px', color: '#ccc' }}>Lv.{building.level}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', color: '#ccc' }}>Efficiency: {building.efficiency}%</span>
                  <button
                    onClick={() => handleUpgrade(building.id)}
                    style={{
                      background: '#00d4ff',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      fontSize: '10px',
                      cursor: 'pointer'
                    }}
                  >
                    Upgrade
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Available Buildings */}
        <div>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Available Buildings</h5>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {territoryData.availableBuildings.map(building => (
              <div key={building.id} style={{ background: '#16213e', padding: '8px', borderRadius: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '14px' }}>{getBuildingIcon(building.type)}</span>
                    <span style={{ fontSize: '12px', color: '#fff', fontWeight: 'bold' }}>{building.name}</span>
                  </div>
                  <span style={{ fontSize: '11px', color: '#ccc' }}>{building.cost} credits</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', color: '#ccc' }}>{building.type.charAt(0).toUpperCase() + building.type.slice(1)}</span>
                  <button
                    onClick={() => handleBuild(building.id)}
                    disabled={!user?.resources?.credits || user.resources.credits < building.cost}
                    style={{
                      background: (!user?.resources?.credits || user.resources.credits < building.cost) ? '#666' : '#00d4ff',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      fontSize: '10px',
                      cursor: 'pointer',
                      opacity: (!user?.resources?.credits || user.resources.credits < building.cost) ? 0.5 : 1
                    }}
                  >
                    Build
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TerritoryView; 