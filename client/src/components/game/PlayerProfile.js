import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore, useApiBaseUrl } from '../../stores/authStore';
import axios from 'axios';

const PlayerProfile = () => {
  const apiBaseUrl = useApiBaseUrl();
  const { user, updateProfile, token } = useAuthStore();
  const [isEditing, setIsEditing] = useState(false);
  const [profileData, setProfileData] = useState({
    username: user?.username || '',
    bio: user?.bio || 'No bio yet...',
    avatar: user?.avatar || 'default-avatar.png',
    career: user?.career || 'soldier',
    countryName: user?.countryName || '',
    countryColor: user?.countryColor || '#00d4ff'
  });

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await axios.get(`${apiBaseUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.user) useAuthStore.getState().updateUser(data.user);
    } catch { /* ignore */ }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const handleSave = async () => {
    try {
      await updateProfile(profileData);
      setIsEditing(false);
      refreshUser();
    } catch (error) {
      console.error('Failed to update profile:', error);
    }
  };

  useEffect(() => {
    if (user) {
      setProfileData(prev => ({
        ...prev,
        username: user.username ?? prev.username,
        bio: user.bio ?? prev.bio,
        avatar: user.avatar ?? prev.avatar,
        career: user.career ?? prev.career,
        countryName: user.countryName ?? prev.countryName ?? '',
        countryColor: user.countryColor ?? prev.countryColor ?? '#00d4ff'
      }));
    }
  }, [user?.username, user?.bio, user?.avatar, user?.career, user?.countryName, user?.countryColor]);

  const careers = [
    { id: 'soldier', name: 'Soldier', color: '#ff6b60' },
    { id: 'entrepreneur', name: 'Entrepreneur', color: '#4ecdc4' },
    { id: 'trader', name: 'Trader', color: '#a259ff' },
    { id: 'politician', name: 'Politician', color: '#8bc34a' }
  ];

  const ACHIEVEMENT_DEFS = [
    { id: 'first_territory', name: 'First Territory', description: 'Claimed your first territory', icon: '🏛️' },
    { id: 'first_build', name: 'First Build', description: 'Built your first building', icon: '🏗️' },
    { id: 'alliance_joined', name: 'Alliance Member', description: 'Joined an alliance', icon: '⚔️' },
    { id: 'territories_1', name: 'Landowner', description: 'Claimed 1 territory', icon: '🏛️' },
    { id: 'territories_5', name: 'Expansion', description: 'Claimed 5 territories', icon: '🗺️' },
    { id: 'territories_10', name: 'Regional Power', description: 'Claimed 10 territories', icon: '🏰' },
    { id: 'territories_50', name: 'Continental', description: 'Claimed 50 territories', icon: '🌍' },
    { id: 'territories_100', name: 'Empire', description: 'Claimed 100 territories', icon: '👑' },
    ...Array.from({ length: 19 }, (_, i) => ({ id: 'core_level_' + (i + 2), name: 'Core Level ' + (i + 2), description: 'Upgraded Core to level ' + (i + 2), icon: '⚡' }))
  ];
  const earnedIds = Array.isArray(user?.achievements) ? user.achievements : [];
  const achievements = ACHIEVEMENT_DEFS.map((a) => ({ ...a, earned: earnedIds.includes(a.id) }));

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
        <h4 style={{ color: '#4ecdc4', margin: '0 0 16px 0', fontSize: '16px' }}>Player Profile</h4>
        
        {/* Basic Info */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Basic Information</h5>
          
          {isEditing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div>
                <label style={{ fontSize: '12px', color: '#ccc', display: 'block', marginBottom: '4px' }}>Username:</label>
                <input
                  type="text"
                  value={profileData.username}
                  onChange={(e) => setProfileData(prev => ({ ...prev, username: e.target.value }))}
                  style={{
                    width: '100%',
                    background: '#16213e',
                    border: '1px solid #0f3460',
                    borderRadius: '4px',
                    padding: '6px 8px',
                    color: '#fff',
                    fontSize: '12px'
                  }}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: '#ccc', display: 'block', marginBottom: '4px' }}>Bio:</label>
                <textarea
                  value={profileData.bio}
                  onChange={(e) => setProfileData(prev => ({ ...prev, bio: e.target.value }))}
                  rows={3}
                  style={{
                    width: '100%',
                    background: '#16213e',
                    border: '1px solid #0f3460',
                    borderRadius: '4px',
                    padding: '6px 8px',
                    color: '#fff',
                    fontSize: '12px',
                    resize: 'vertical'
                  }}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: '#ccc', display: 'block', marginBottom: '4px' }}>Career:</label>
                <select
                  value={profileData.career}
                  onChange={(e) => setProfileData(prev => ({ ...prev, career: e.target.value }))}
                  style={{
                    width: '100%',
                    background: '#16213e',
                    border: '1px solid #0f3460',
                    borderRadius: '4px',
                    padding: '6px 8px',
                    color: '#fff',
                    fontSize: '12px'
                  }}
                >
                  {careers.map(career => (
                    <option key={career.id} value={career.id}>{career.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12px', color: '#ccc', display: 'block', marginBottom: '4px' }}>Country name (on map):</label>
                <input
                  type="text"
                  placeholder="Display name for your territories"
                  value={profileData.countryName}
                  onChange={(e) => setProfileData(prev => ({ ...prev, countryName: e.target.value }))}
                  style={{
                    width: '100%',
                    background: '#16213e',
                    border: '1px solid #0f3460',
                    borderRadius: '4px',
                    padding: '6px 8px',
                    color: '#fff',
                    fontSize: '12px'
                  }}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: '#ccc', display: 'block', marginBottom: '4px' }}>Map color (hex):</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="color"
                    value={profileData.countryColor?.startsWith('#') ? profileData.countryColor : '#00d4ff'}
                    onChange={(e) => setProfileData(prev => ({ ...prev, countryColor: e.target.value }))}
                    style={{ width: 40, height: 28, padding: 0, border: 'none', cursor: 'pointer', background: 'transparent' }}
                  />
                  <input
                    type="text"
                    placeholder="#00d4ff"
                    value={profileData.countryColor}
                    onChange={(e) => setProfileData(prev => ({ ...prev, countryColor: e.target.value || '#00d4ff' }))}
                    style={{
                      flex: 1,
                      background: '#16213e',
                      border: '1px solid #0f3460',
                      borderRadius: '4px',
                      padding: '6px 8px',
                      color: '#fff',
                      fontSize: '12px'
                    }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                <button
                  onClick={handleSave}
                  style={{
                    background: '#4ecdc4',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    flex: 1
                  }}
                >
                  Save
                </button>
                <button
                  onClick={() => setIsEditing(false)}
                  style={{
                    background: '#666',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    flex: 1
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div style={{ marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Username: </span>
                <span style={{ fontSize: '12px', color: '#fff' }}>{profileData.username}</span>
              </div>
              <div style={{ marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Level: </span>
                <span style={{ fontSize: '12px', color: '#4ecdc4' }}>{user?.level || 1}</span>
              </div>
              <div style={{ marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Career: </span>
                <span style={{ fontSize: '12px', color: '#fff' }}>{careers.find(c => c.id === profileData.career)?.name}</span>
              </div>
              <div style={{ marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#ccc' }}>Bio: </span>
                <span style={{ fontSize: '12px', color: '#fff', wordWrap: 'break-word' }}>{profileData.bio}</span>
              </div>
              <button
                onClick={() => setIsEditing(true)}
                style={{
                  background: '#4ecdc4',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '6px 12px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  width: '100%'
                }}
              >
                Edit Profile
              </button>
            </div>
          )}
        </div>

        {/* Statistics */}
        <div style={{ marginBottom: '20px' }}>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Statistics</h5>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div style={{ background: '#16213e', padding: '8px', borderRadius: '4px', textAlign: 'center' }}>
              <div style={{ fontSize: '16px', color: '#4ecdc4', fontWeight: 'bold' }}>{user?.stats?.battlesWon || 0}</div>
              <div style={{ fontSize: '10px', color: '#ccc' }}>Battles Won</div>
            </div>
            <div style={{ background: '#16213e', padding: '8px', borderRadius: '4px', textAlign: 'center' }}>
              <div style={{ fontSize: '16px', color: '#ffa726', fontWeight: 'bold' }}>{user?.stats?.territoriesCaptured || 0}</div>
              <div style={{ fontSize: '10px', color: '#ccc' }}>Territories</div>
            </div>
            <div style={{ background: '#16213e', padding: '8px', borderRadius: '4px', textAlign: 'center' }}>
              <div style={{ fontSize: '16px', color: '#a259ff', fontWeight: 'bold' }}>{user?.stats?.totalEarnings || 0}</div>
              <div style={{ fontSize: '10px', color: '#ccc' }}>Total Earnings</div>
            </div>
            <div style={{ background: '#16213e', padding: '8px', borderRadius: '4px', textAlign: 'center' }}>
              <div style={{ fontSize: '16px', color: '#8bc34a', fontWeight: 'bold' }}>{user?.experience || 0}</div>
              <div style={{ fontSize: '10px', color: '#ccc' }}>Experience</div>
            </div>
          </div>
        </div>

        {/* Achievements */}
        <div>
          <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Achievements</h5>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {achievements.map(achievement => (
              <div
                key={achievement.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px',
                  background: achievement.earned ? '#16213e' : '#1a1a1a',
                  borderRadius: '4px',
                  opacity: achievement.earned ? 1 : 0.6
                }}
              >
                <span style={{ fontSize: '16px' }}>{achievement.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '11px', color: achievement.earned ? '#fff' : '#666', fontWeight: 'bold' }}>
                    {achievement.name}
                  </div>
                  <div style={{ fontSize: '10px', color: achievement.earned ? '#ccc' : '#666' }}>
                    {achievement.description}
                  </div>
                </div>
                {achievement.earned && (
                  <span style={{ fontSize: '12px', color: '#4ecdc4' }}>✓</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlayerProfile; 