import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';

const PlayerProfile = () => {
  const { user, updateProfile } = useAuthStore();
  const [isEditing, setIsEditing] = useState(false);
  const [profileData, setProfileData] = useState({
    username: user?.username || '',
    bio: user?.bio || 'No bio yet...',
    avatar: user?.avatar || 'default-avatar.png',
    career: user?.career || 'soldier'
  });

  const handleSave = async () => {
    try {
      await updateProfile(profileData);
      setIsEditing(false);
      // You could add a toast notification here
    } catch (error) {
      console.error('Failed to update profile:', error);
    }
  };

  const careers = [
    { id: 'soldier', name: 'Soldier', color: '#ff6b60' },
    { id: 'entrepreneur', name: 'Entrepreneur', color: '#4ecdc4' },
    { id: 'trader', name: 'Trader', color: '#a259ff' },
    { id: 'politician', name: 'Politician', color: '#8bc34a' }
  ];

  const achievements = [
    { id: 1, name: 'First Territory', description: 'Claimed your first territory', earned: true, icon: '🏛️' },
    { id: 2, name: 'Resource Master', description: 'Collected 10,000 resources', earned: true, icon: '💰' },
    { id: 3, name: 'Alliance Leader', description: 'Formed an alliance', earned: false, icon: '⚔️' },
    { id: 4, name: 'Nexus Core', description: 'Built a Nexus Core', earned: false, icon: '⚡' }
  ];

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