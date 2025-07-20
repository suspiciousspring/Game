import React, { useState } from 'react';
import { ComposableMap, Geographies, Geography, ZoomableGroup } from 'react-simple-maps';

const geoUrl = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

function Game() {
  const [selectedRegion, setSelectedRegion] = useState(null);
  const [playerStats] = useState({
    username: "Commander",
    level: 15,
    resources: {
      energy: 1250,
      materials: 850,
      credits: 3200
    },
    territories: 8,
    alliance: "Nexus Elite"
  });
  const [gameStats] = useState({
    totalPlayers: 1247,
    activeAlliances: 23,
    worldEvents: 3
  });

  const handleRegionClick = (geo) => {
    setSelectedRegion({
      name: geo.properties.name,
      population: Math.floor(Math.random() * 10000000),
      resources: Math.floor(Math.random() * 500),
      controller: Math.random() > 0.7 ? playerStats.alliance : "Unclaimed",
      status: Math.random() > 0.5 ? "Peaceful" : "Conflict"
    });
  };

  return (
    <div style={{ display: 'flex', height: '100vh', background: '#0a0a0a', color: '#e0e0e0' }}>
      {/* Dashboard Sidebar */}
      <div style={{ width: '320px', background: '#16213e', borderRight: '2px solid #0f3460', padding: '20px', overflowY: 'auto' }}>
        <h2 style={{ color: '#00d4ff', marginBottom: '20px' }}>Nexus Dominion</h2>
        {/* Player Stats */}
        <div style={{ marginBottom: '30px' }}>
          <h3 style={{ color: '#00d4ff', marginBottom: '15px' }}>Commander Profile</h3>
          <div style={{ background: '#1a1a2e', padding: '15px', borderRadius: '8px' }}>
            <p><strong>Username:</strong> {playerStats.username}</p>
            <p><strong>Level:</strong> {playerStats.level}</p>
            <p><strong>Alliance:</strong> {playerStats.alliance}</p>
            <p><strong>Territories:</strong> {playerStats.territories}</p>
          </div>
        </div>
        {/* Resources */}
        <div style={{ marginBottom: '30px' }}>
          <h3 style={{ color: '#00d4ff', marginBottom: '15px' }}>Resources</h3>
          <div style={{ background: '#1a1a2e', padding: '15px', borderRadius: '8px' }}>
            <p><strong>Energy:</strong> {playerStats.resources.energy.toLocaleString()}</p>
            <p><strong>Materials:</strong> {playerStats.resources.materials.toLocaleString()}</p>
            <p><strong>Credits:</strong> {playerStats.resources.credits.toLocaleString()}</p>
          </div>
        </div>
        {/* Game Stats */}
        <div style={{ marginBottom: '30px' }}>
          <h3 style={{ color: '#00d4ff', marginBottom: '15px' }}>World Status</h3>
          <div style={{ background: '#1a1a2e', padding: '15px', borderRadius: '8px' }}>
            <p><strong>Active Players:</strong> {gameStats.totalPlayers.toLocaleString()}</p>
            <p><strong>Alliances:</strong> {gameStats.activeAlliances}</p>
            <p><strong>Active Events:</strong> {gameStats.worldEvents}</p>
          </div>
        </div>
        {/* Selected Region Info */}
        {selectedRegion && (
          <div style={{ marginBottom: '30px' }}>
            <h3 style={{ color: '#00d4ff', marginBottom: '15px' }}>Selected Region</h3>
            <div style={{ background: '#1a1a2e', padding: '15px', borderRadius: '8px' }}>
              <p><strong>Name:</strong> {selectedRegion.name}</p>
              <p><strong>Population:</strong> {selectedRegion.population.toLocaleString()}</p>
              <p><strong>Resources:</strong> {selectedRegion.resources}</p>
              <p><strong>Controller:</strong> {selectedRegion.controller}</p>
              <p><strong>Status:</strong> {selectedRegion.status}</p>
              <button style={{
                background: 'linear-gradient(135deg, #00d4ff 0%, #0099cc 100%)',
                color: '#fff',
                border: 'none',
                padding: '8px 16px',
                borderRadius: '4px',
                cursor: 'pointer',
                marginTop: '10px',
                width: '100%'
              }}>
                Deploy Forces
              </button>
            </div>
          </div>
        )}
        {/* Quick Actions */}
        <div>
          <h3 style={{ color: '#00d4ff', marginBottom: '15px' }}>Quick Actions</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button style={{
              background: 'linear-gradient(135deg, #00d4ff 0%, #0099cc 100%)',
              color: '#fff',
              border: 'none',
              padding: '10px',
              borderRadius: '4px',
              cursor: 'pointer'
            }}>
              Build Nexus Core
            </button>
            <button style={{
              background: 'linear-gradient(135deg, #ff6b60 0%, #ee5a52 100%)',
              color: '#fff',
              border: 'none',
              padding: '10px',
              borderRadius: '4px',
              cursor: 'pointer'
            }}>
              Launch Attack
            </button>
            <button style={{
              background: 'linear-gradient(135deg, #4ecdc4 0%, #44a08d 100%)',
              color: '#fff',
              border: 'none',
              padding: '10px',
              borderRadius: '4px',
              cursor: 'pointer'
            }}>
              Form Alliance
            </button>
          </div>
        </div>
      </div>
      {/* Map Container */}
      <div style={{ flex: 1, position: 'relative', background: '#0a0a0a' }}>
        <div style={{
          position: 'absolute',
          top: 20,
          left: 20,
          background: 'rgba(22, 33, 62, 0.9)',
          padding: '10px 15px',
          borderRadius: '8px',
          border: '1px solid #03460f',
          zIndex: 1000
        }}>
          <h3 style={{ margin: 0, color: '#00d4ff' }}>World Map</h3>
          <p style={{ margin: '5px 0 0 0', fontSize: '14px' }}>
            Click on regions to view details and deploy forces
          </p>
        </div>
        <ComposableMap
          projection="geoMercator"
          projectionConfig={{ scale: 147 }}
          style={{ width: '100%', height: '100vh', background: '#0a0a0a' }}
        >
          <ZoomableGroup>
            <Geographies geography={geoUrl}>
              {({ geographies }) =>
                geographies.map((geo) => (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    onClick={() => handleRegionClick(geo)}
                    style={{
                      default: {
                        fill: "#1a1a2e",
                        stroke: "#0f3460",
                        strokeWidth: 0.5,
                        outline: "none",
                      },
                      hover: {
                        fill: "#16213e",
                        stroke: "#00d4ff",
                        strokeWidth: 1,
                        outline: "none",
                      },
                      pressed: {
                        fill: "#0f3460",
                        stroke: "#00d4ff",
                        strokeWidth: 1,
                        outline: "none",
                      },
                    }}
                  />
                ))
              }
            </Geographies>
          </ZoomableGroup>
        </ComposableMap>
      </div>
    </div>
  );
}

export default Game; 