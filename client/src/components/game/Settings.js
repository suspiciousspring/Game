import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../stores/authStore';
import toast from 'react-hot-toast';

const DEFAULT_SETTINGS = {
  notifications: {
    chat: true,
    combat: true,
    resources: true,
    alliance: true
  },
  graphics: {
    quality: 'medium',
    animations: true,
    particles: true
  },
  sound: {
    master: 80,
    music: 60,
    sfx: 70,
    voice: 50
  },
  gameplay: {
    autoCollect: false,
    confirmActions: true,
    showTutorials: true
  }
};

const Settings = () => {
  const { user, updateProfile } = useAuthStore();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  useEffect(() => {
    if (user?.settings && typeof user.settings === 'object') {
      setSettings(prev => ({
        ...DEFAULT_SETTINGS,
        ...prev,
        ...user.settings,
        notifications: { ...DEFAULT_SETTINGS.notifications, ...prev.notifications, ...(user.settings.notifications || {}) },
        graphics: { ...DEFAULT_SETTINGS.graphics, ...prev.graphics, ...(user.settings.graphics || {}) },
        sound: { ...DEFAULT_SETTINGS.sound, ...prev.sound, ...(user.settings.sound || {}) },
        gameplay: { ...DEFAULT_SETTINGS.gameplay, ...prev.gameplay, ...(user.settings.gameplay || {}) }
      }));
    }
  }, [user?.settings]);

  const handleSettingChange = (category, key, value) => {
    setSettings(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [key]: value
      }
    }));
  };

  const saveSettings = async () => {
    try {
      await updateProfile({ settings });
      toast.success('Settings saved');
    } catch (error) {
      console.error('Failed to save settings:', error);
      toast.error(error?.message || 'Failed to save settings');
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
        <h4 style={{ color: '#8bc34a', margin: '0 0 16px 0', fontSize: '16px' }}>Settings</h4>
        
        {/* Notifications */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Notifications</h5>
          {Object.entries(settings.notifications).map(([key, value]) => (
            <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
              <input
                type="checkbox"
                checked={value}
                onChange={(e) => handleSettingChange('notifications', key, e.target.checked)}
                style={{ accentColor: '#8bc34a' }}
              />
            </div>
          ))}
        </div>

        {/* Graphics */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Graphics</h5>
          <div style={{ marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', color: '#ccc' }}>Quality:</span>
            <select
              value={settings.graphics.quality}
              onChange={(e) => handleSettingChange('graphics', 'quality', e.target.value)}
              style={{ 
                marginLeft: '8px', 
                background: '#16213e', 
                color: '#fff', 
                border: '1px solid #0f3460',
                borderRadius: '4px',
                padding: '2px 6px',
                fontSize: '12px'
              }}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          {Object.entries(settings.graphics).filter(([key]) => key !== 'quality').map(([key, value]) => (
            <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
              <input
                type="checkbox"
                checked={value}
                onChange={(e) => handleSettingChange('graphics', key, e.target.checked)}
                style={{ accentColor: '#8bc34a' }}
              />
            </div>
          ))}
        </div>

        {/* Sound */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Sound</h5>
          {Object.entries(settings.sound).map(([key, value]) => (
            <div key={key} style={{ marginBottom: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ fontSize: '12px', color: '#ccc' }}>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
                <span style={{ fontSize: '12px', color: '#8bc34a' }}>{value}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={value}
                onChange={(e) => handleSettingChange('sound', key, parseInt(e.target.value))}
                style={{ width: '100%', accentColor: '#8bc34a' }}
              />
            </div>
          ))}
        </div>

        {/* Gameplay */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Gameplay</h5>
          {Object.entries(settings.gameplay).map(([key, value]) => (
            <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#ccc' }}>{key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}</span>
              <input
                type="checkbox"
                checked={value}
                onChange={(e) => handleSettingChange('gameplay', key, e.target.checked)}
                style={{ accentColor: '#8bc34a' }}
              />
            </div>
          ))}
        </div>

        {/* Save Button */}
        <button
          onClick={saveSettings}
          style={{
            background: '#8bc34a',
            color: '#fff',
            border: 'none',
            borderRadius: '6px',
            padding: '8px 16px',
            fontSize: '12px',
            cursor: 'pointer',
            width: '100%'
          }}
        >
          Save Settings
        </button>
      </div>
  </div>
);
};

export default Settings; 