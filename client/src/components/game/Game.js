import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import { useHistory } from 'react-router-dom';
import toast from 'react-hot-toast';
import WorldMap from './WorldMap';
import CountryManagement from './CountryManagement';
import PlayerProfile from './PlayerProfile';
import NexusCore from './NexusCore';
import Settings from './Settings';
import Chat from './Chat';
import TerritoryView from './TerritoryView';

function Game() {
  const { user, logout, token } = useAuthStore();
  const { initializeGame, disconnectGame, isConnected } = useGameStore();
  const history = useHistory();
  const [dialog, setDialog] = useState(null);

  // Initialize game connection on mount
  useEffect(() => {
    if (token) {
      initializeGame();
    }
    
    return () => {
      disconnectGame();
    };
  }, [token, initializeGame, disconnectGame]);

  // Update user resources when game state updates
  useEffect(() => {
    const interval = setInterval(async () => {
      if (isConnected && user) {
        // Resources are automatically updated via socket events
        // This is just a placeholder for any additional updates needed
      }
    }, 30000); // Check every 30 seconds

    return () => clearInterval(interval);
  }, [isConnected, user]);

  const handleLogout = () => {
    disconnectGame();
    logout();
    history.push('/login');
    toast.success('Logged out successfully');
  };

  // Floating menu button
  const menuButtonStyle = {
    position: 'absolute',
    top: 24,
    left: 24,
    zIndex: 2000,
    display: 'flex',
    flexDirection: 'column',
    gap: 12
  };

  // Compact dialog style - positioned on right side, taking ~1/4 to 1/2 of screen
  const dialogStyle = {
    position: 'fixed',
    top: '5vh',
    right: '2vw',
    background: '#1a1a2e',
    color: '#e0e0e0',
    borderRadius: 12,
    boxShadow: '0 4px 32px rgba(0,0,0,0.7)',
    zIndex: 3000,
    width: '300px !important',
    maxWidth: '300px !important',
    minWidth: '300px !important',
    height: '60vh !important',
    maxHeight: '60vh !important',
    minHeight: '350px !important',
    overflow: 'hidden !important',
    padding: '0 !important',
    border: '2px solid #0f3460',
    boxSizing: 'border-box !important',
    display: 'flex !important',
    flexDirection: 'column !important',
    resize: 'none !important'
  };

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', background: '#0a0a0a', color: '#e0e0e0' }}>
      {/* Your inventory (spending uses these values) */}
      {user && (
        <div style={{
          position: 'absolute',
          top: 24,
          right: 24,
          zIndex: 2000,
          background: 'rgba(22, 33, 62, 0.95)',
          border: '2px solid #0f3460',
          borderRadius: 8,
          padding: '12px 16px',
          display: 'flex',
          gap: '16px',
          alignItems: 'center',
          boxShadow: '0 4px 16px rgba(0,0,0,0.5)'
        }}>
          <div style={{ fontSize: '11px', color: '#888', marginRight: '4px', whiteSpace: 'nowrap' }}>Your inventory</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#ffa726', fontSize: '14px', fontWeight: 'bold' }}>💰</span>
            <span style={{ color: '#fff', fontSize: '12px' }}>{Math.floor((user.resources && user.resources.credits) || 0).toLocaleString()}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#00d4ff', fontSize: '14px', fontWeight: 'bold' }}>⚡</span>
            <span style={{ color: '#fff', fontSize: '12px' }}>{Math.floor((user.resources && user.resources.energy) || 0).toLocaleString()}/{(user.resources && user.resources.maxEnergy) || 500}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#4ecdc4', fontSize: '14px', fontWeight: 'bold' }}>🪵</span>
            <span style={{ color: '#fff', fontSize: '12px' }}>{Math.floor((user.resources && user.resources.lumber) || 0).toLocaleString()}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#8bc34a', fontSize: '14px', fontWeight: 'bold' }}>🌾</span>
            <span style={{ color: '#fff', fontSize: '12px' }}>{Math.floor((user.resources && user.resources.food) || 0).toLocaleString()}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#a259ff', fontSize: '14px', fontWeight: 'bold' }}>🔬</span>
            <span style={{ color: '#fff', fontSize: '12px' }}>{Math.floor((user.resources && user.resources.technology) || 0).toLocaleString()}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#ff6b60', fontSize: '14px', fontWeight: 'bold' }}>👑</span>
            <span style={{ color: '#fff', fontSize: '12px' }}>{Math.floor((user.resources && user.resources.influence) || 0).toLocaleString()}</span>
          </div>
          {!isConnected && (
            <div style={{ 
              marginLeft: '8px', 
              padding: '2px 6px', 
              background: '#ff4444', 
              borderRadius: '4px', 
              fontSize: '10px',
              color: '#fff'
            }}>
              Offline
            </div>
          )}
        </div>
      )}

      {/* Floating menu */}
      <div style={menuButtonStyle}>
        <button onClick={() => setDialog('territory')} style={{ background: '#00d4ff', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}>Territory</button>
        <button onClick={() => setDialog('nexus')} style={{ background: '#ff6b60', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}>Core</button>
        <button onClick={() => setDialog('profile')} style={{ background: '#4ecdc4', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}>Profile</button>
        <button onClick={() => setDialog('country')} style={{ background: '#a259ff', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}>Manage Country</button>
        <button onClick={() => setDialog('chat')} style={{ background: '#ffa726', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}>Chat</button>
        <button onClick={() => setDialog('settings')} style={{ background: '#8bc34a', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}>Settings</button>
        <button onClick={handleLogout} style={{ background: '#ff4444', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}>Logout</button>
      </div>

      {/* Compact Dialogs - no overlay */}
      {dialog === 'territory' && (
        <div style={dialogStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #0f3460', flexShrink: 0 }}>
            <h3 style={{ margin: 0, color: '#00d4ff' }}>Territory</h3>
            <button onClick={() => setDialog(null)} style={{ background: 'none', color: '#fff', border: 'none', fontSize: 22, cursor: 'pointer' }}>&times;</button>
          </div>
          <div style={{ 
            flex: 1, 
            overflow: 'hidden',
            width: '100%',
            maxWidth: '100%',
            height: '100%',
            maxHeight: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={{
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              overflow: 'hidden',
              boxSizing: 'border-box'
            }}>
              <TerritoryView />
            </div>
          </div>
        </div>
      )}
      {dialog === 'nexus' && (
        <div style={dialogStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #0f3460', flexShrink: 0 }}>
            <h3 style={{ margin: 0, color: '#ff6b60' }}>Core</h3>
            <button onClick={() => setDialog(null)} style={{ background: 'none', color: '#fff', border: 'none', fontSize: 22, cursor: 'pointer' }}>&times;</button>
          </div>
          <div style={{ 
            flex: 1, 
            overflow: 'hidden',
            width: '100%',
            maxWidth: '100%',
            height: '100%',
            maxHeight: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={{
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              overflow: 'hidden',
              boxSizing: 'border-box'
            }}>
              <NexusCore />
            </div>
          </div>
        </div>
      )}
      {dialog === 'profile' && (
        <div style={dialogStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #0f3460', flexShrink: 0 }}>
            <h3 style={{ margin: 0, color: '#4ecdc4' }}>Profile</h3>
            <button onClick={() => setDialog(null)} style={{ background: 'none', color: '#fff', border: 'none', fontSize: 22, cursor: 'pointer' }}>&times;</button>
          </div>
          <div style={{ 
            flex: 1, 
            overflow: 'hidden',
            width: '100%',
            maxWidth: '100%',
            height: '100%',
            maxHeight: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={{
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              overflow: 'hidden',
              boxSizing: 'border-box'
            }}>
              <PlayerProfile />
            </div>
          </div>
        </div>
      )}
      {dialog === 'country' && (
        <div style={dialogStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #0f3460', flexShrink: 0 }}>
            <h3 style={{ margin: 0, color: '#a259ff' }}>Manage Country</h3>
            <button onClick={() => setDialog(null)} style={{ background: 'none', color: '#fff', border: 'none', fontSize: 22, cursor: 'pointer' }}>&times;</button>
          </div>
          <div style={{ 
            flex: 1, 
            overflow: 'hidden',
            width: '100%',
            maxWidth: '100%',
            height: '100%',
            maxHeight: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={{
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              overflow: 'hidden',
              boxSizing: 'border-box'
            }}>
              <CountryManagement />
            </div>
          </div>
        </div>
      )}
      {dialog === 'chat' && (
        <div style={dialogStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #0f3460', flexShrink: 0 }}>
            <h3 style={{ margin: 0, color: '#ffa726' }}>Chat</h3>
            <button onClick={() => setDialog(null)} style={{ background: 'none', color: '#fff', border: 'none', fontSize: 22, cursor: 'pointer' }}>&times;</button>
          </div>
          <div style={{ 
            flex: 1, 
            overflow: 'hidden',
            width: '100%',
            maxWidth: '100%',
            height: '100%',
            maxHeight: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={{
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              overflow: 'hidden',
              boxSizing: 'border-box'
            }}>
              <Chat />
            </div>
          </div>
        </div>
      )}
      {dialog === 'settings' && (
        <div style={dialogStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid #0f3460', flexShrink: 0 }}>
            <h3 style={{ margin: 0, color: '#8bc34a' }}>Settings</h3>
            <button onClick={() => setDialog(null)} style={{ background: 'none', color: '#fff', border: 'none', fontSize: 22, cursor: 'pointer' }}>&times;</button>
          </div>
          <div style={{ 
            flex: 1, 
            overflow: 'hidden',
            width: '100%',
            maxWidth: '100%',
            height: '100%',
            maxHeight: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={{
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              overflow: 'hidden',
              boxSizing: 'border-box'
            }}>
              <Settings />
            </div>
          </div>
        </div>
      )}

      {/* World Map with province functionality */}
      <div style={{ width: '100vw', height: '100vh' }}>
        <WorldMap key="world-map" />
      </div>

    </div>
  );
}

export default Game; 