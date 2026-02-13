import React, { useState, useEffect } from 'react';
import { Routes, Route, useHistory } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FiMap, 
  FiUser, 
  FiSettings, 
  FiLogOut, 
  FiZap, 
  FiShield, 
  FiDollarSign,
  FiUsers,
  FiMessageSquare,
  FiBell,
  FiRefreshCw,
  FiBriefcase
} from 'react-icons/fi';
import { useAuthStore } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import toast from 'react-hot-toast';

// Components
import WorldMap from '../game/WorldMap';
import TerritoryView from '../game/TerritoryView';
import NexusCore from '../game/NexusCore';
import PlayerProfile from '../game/PlayerProfile';
import Chat from '../game/Chat';
import Notifications from '../game/Notifications';
import Settings from '../game/Settings';
import CountryManagement from '../game/CountryManagement';
import Work from '../game/Work';

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
`;

const glow = keyframes`
  0%, 100% { box-shadow: 0 0 5px #00d4ff; }
  50% { box-shadow: 0 0 20px #00d4ff, 0 0 30px #00d4ff; }
`;

const GameContainer = styled.div`
  display: flex;
  height: 100vh;
  background: linear-gradient(135deg, #0a0a0a 0%, #1a1a2e 50%, #16213e 100%);
  overflow: hidden;
`;

const Sidebar = styled.div`
  width: 280px;
  background: rgba(26, 26, 46, 0.95);
  backdrop-filter: blur(10px);
  border-right: 1px solid rgba(0, 212, 255, 0.3);
  display: flex;
  flex-direction: column;
  position: relative;
  z-index: 10;
`;

const SidebarHeader = styled.div`
  padding: 1.5rem;
  border-bottom: 1px solid rgba(0, 212, 255, 0.2);
`;

const GameTitle = styled.h1`
  color: #00d4ff;
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 0.5rem;
  text-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
`;

const PlayerInfo = styled.div`
  color: #a0a0a0;
  font-size: 0.9rem;
`;

const PlayerLevel = styled.span`
  color: #00ff88;
  font-weight: 600;
`;

const Navigation = styled.nav`
  flex: 1;
  padding: 1rem 0;
`;

const NavItem = styled(motion.button)`
  width: 100%;
  padding: 1rem 1.5rem;
  background: none;
  border: none;
  color: #e0e0e0;
  display: flex;
  align-items: center;
  gap: 1rem;
  font-size: 1rem;
  cursor: pointer;
  transition: all 0.3s ease;
  position: relative;

  &:hover {
    background: rgba(0, 212, 255, 0.1);
    color: #00d4ff;
  }

  &.active {
    background: rgba(0, 212, 255, 0.2);
    color: #00d4ff;
    border-right: 3px solid #00d4ff;
  }

  svg {
    font-size: 1.2rem;
  }
`;

const ResourceBar = styled.div`
  padding: 1rem 1.5rem;
  border-top: 1px solid rgba(0, 212, 255, 0.2);
  background: rgba(0, 0, 0, 0.2);
`;

const ResourceItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
  font-size: 0.9rem;

  &:last-child {
    margin-bottom: 0;
  }
`;

const ResourceLabel = styled.span`
  color: #a0a0a0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const ResourceValue = styled.span`
  color: #00d4ff;
  font-weight: 600;
`;

const MainContent = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
`;

const ContentArea = styled(motion.div)`
  height: 100%;
  width: 100%;
`;

const TopBar = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 60px;
  background: rgba(26, 26, 46, 0.9);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(0, 212, 255, 0.3);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2rem;
  z-index: 5;
`;

const TerritoryInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
`;

const TerritoryName = styled.h2`
  color: #00d4ff;
  font-size: 1.2rem;
  font-weight: 600;
`;

const TerritoryType = styled.span`
  color: #a0a0a0;
  font-size: 0.9rem;
  padding: 0.25rem 0.75rem;
  background: rgba(0, 212, 255, 0.1);
  border-radius: 15px;
  border: 1px solid rgba(0, 212, 255, 0.3);
`;

const WeatherIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #a0a0a0;
  font-size: 0.9rem;
`;

const ActionButtons = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
`;

const ActionButton = styled(motion.button)`
  background: rgba(0, 212, 255, 0.1);
  border: 1px solid rgba(0, 212, 255, 0.3);
  color: #00d4ff;
  padding: 0.5rem 1rem;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  gap: 0.5rem;

  &:hover {
    background: rgba(0, 212, 255, 0.2);
    transform: translateY(-1px);
  }
`;

const NotificationBadge = styled.div`
  position: relative;
  
  &::after {
    content: '';
    position: absolute;
    top: -2px;
    right: -2px;
    width: 8px;
    height: 8px;
    background: #ff4444;
    border-radius: 50%;
    animation: ${pulse} 2s infinite;
  }
`;

const LogoutButton = styled(motion.button)`
  background: rgba(255, 68, 68, 0.1);
  border: 1px solid rgba(255, 68, 68, 0.3);
  color: #ff4444;
  padding: 0.5rem 1rem;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  gap: 0.5rem;

  &:hover {
    background: rgba(255, 68, 68, 0.2);
    transform: translateY(-1px);
  }
`;

const GameLayout = () => {
  const [activeTab, setActiveTab] = useState('map');
  const [showNotifications, setShowNotifications] = useState(false);
  const { user, logout, gatherResources } = useAuthStore();
  const { 
    isConnected, 
    currentTerritory, 
    getCurrentWeather,
    getNexusCore,
    disconnectGame 
  } = useGameStore();
  const history = useHistory();

  const weather = getCurrentWeather();
  const nexusCore = getNexusCore();

  const handleLogout = () => {
    disconnectGame();
    logout();
    history.push('/login');
    toast.success('Logged out successfully');
  };

  const handleGatherResources = async () => {
    try {
      const result = await gatherResources();
      if (result.success) {
        toast.success('Resources gathered successfully!');
      } else {
        toast.error(result.error || 'Failed to gather resources');
      }
    } catch (error) {
      toast.error('Failed to gather resources');
    }
  };

  const navItems = [
    { id: 'map', label: 'World Map', icon: FiMap },
    { id: 'territory', label: 'Territory', icon: FiShield },
    { id: 'work', label: 'Work', icon: FiBriefcase },
    { id: 'nexus', label: 'Nexus Core', icon: FiZap },
    { id: 'profile', label: 'Profile', icon: FiUser },
    { id: 'country', label: 'Manage Country', icon: FiSettings },
    { id: 'chat', label: 'Chat', icon: FiMessageSquare },
    { id: 'settings', label: 'Settings', icon: FiSettings },
  ];

  return (
    <GameContainer>
      <Sidebar>
        <SidebarHeader>
          <GameTitle>NEXUS DOMINION</GameTitle>
          <PlayerInfo>
            <PlayerLevel>Level {user?.level || 1}</PlayerLevel> • {user?.username}
          </PlayerInfo>
        </SidebarHeader>

        <Navigation>
          {navItems.map((item) => (
            <NavItem
              key={item.id}
              className={activeTab === item.id ? 'active' : ''}
              onClick={() => setActiveTab(item.id)}
              whileHover={{ x: 5 }}
              whileTap={{ scale: 0.95 }}
            >
              <item.icon />
              {item.label}
            </NavItem>
          ))}
        </Navigation>

        <ResourceBar>
          <div style={{ fontSize: '0.75rem', color: '#888', marginBottom: '0.5rem', fontWeight: 600 }}>Your inventory</div>
          <ResourceItem>
            <ResourceLabel>
              <FiDollarSign />
              Credits
            </ResourceLabel>
            <ResourceValue>{typeof user?.resources?.credits === 'number' ? user.resources.credits : 0}</ResourceValue>
          </ResourceItem>
          <ResourceItem>
            <ResourceLabel>
              <FiZap />
              Energy
            </ResourceLabel>
            <ResourceValue>{typeof user?.resources?.energy === 'number' ? user.resources.energy : 0}</ResourceValue>
          </ResourceItem>
          <ResourceItem>
            <ResourceLabel>
              <FiShield />
              Materials
            </ResourceLabel>
            <ResourceValue>{typeof user?.resources?.materials === 'number' ? user.resources.materials : 0}</ResourceValue>
          </ResourceItem>
          <ResourceItem>
            <ResourceLabel>
              <FiUsers />
              Influence
            </ResourceLabel>
            <ResourceValue>{typeof user?.resources?.influence === 'number' ? user.resources.influence : 0}</ResourceValue>
          </ResourceItem>
          <button
            style={{
              marginTop: '1rem',
              width: '100%',
              padding: '0.75rem',
              background: 'linear-gradient(135deg, #00d4ff 0%, #0099cc 100%)',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 'bold',
              fontSize: '1rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem'
            }}
            onClick={handleGatherResources}
          >
            <FiRefreshCw /> Gather Resources
          </button>
        </ResourceBar>
      </Sidebar>

      <MainContent>
        <TopBar>
          <TerritoryInfo>
            <TerritoryName>
              {currentTerritory?.name || 'Unknown Territory'}
            </TerritoryName>
            <TerritoryType>
              {currentTerritory?.type || 'unknown'}
            </TerritoryType>
            <WeatherIndicator>
              🌦️ {weather}
            </WeatherIndicator>
          </TerritoryInfo>

          <ActionButtons>
            <ActionButton
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowNotifications(!showNotifications)}
            >
              <NotificationBadge>
                <FiBell />
              </NotificationBadge>
              Notifications
            </ActionButton>
            
            <LogoutButton
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleLogout}
            >
              <FiLogOut />
              Logout
            </LogoutButton>
          </ActionButtons>
        </TopBar>

        <ContentArea
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <AnimatePresence mode="wait">
            {activeTab === 'map' && (
              <motion.div
                key="map"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                style={{ height: '100%', paddingTop: '60px' }}
              >
                <WorldMap />
              </motion.div>
            )}

            {activeTab === 'territory' && (
              <motion.div
                key="territory"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                style={{ height: '100%', paddingTop: '60px' }}
              >
                <TerritoryView />
              </motion.div>
            )}

            {activeTab === 'work' && (
              <motion.div
                key="work"
                initial={{ opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                style={{
                  height: '100%',
                  minHeight: 300,
                  paddingTop: '60px',
                  padding: 24,
                  overflowY: 'auto',
                  background: 'linear-gradient(135deg, #0a0a12 0%, #1a1a2e 100%)',
                }}
              >
                <Work />
              </motion.div>
            )}

            {activeTab === 'nexus' && (
              <motion.div
                key="nexus"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                style={{ height: '100%', paddingTop: '60px' }}
              >
                <NexusCore />
              </motion.div>
            )}

            {activeTab === 'profile' && (
              <motion.div
                key="profile"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                style={{ height: '100%', paddingTop: '60px' }}
              >
                <PlayerProfile />
              </motion.div>
            )}

            {activeTab === 'country' && (
              <motion.div
                key="country"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                style={{ height: '100%', paddingTop: '60px' }}
              >
                <CountryManagement />
              </motion.div>
            )}

            {activeTab === 'chat' && (
              <motion.div
                key="chat"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                style={{ height: '100%', paddingTop: '60px' }}
              >
                <Chat />
              </motion.div>
            )}

            {activeTab === 'settings' && (
              <motion.div
                key="settings"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                style={{ height: '100%', paddingTop: '60px' }}
              >
                <Settings />
              </motion.div>
            )}
          </AnimatePresence>
        </ContentArea>

        {showNotifications && (
          <Notifications onClose={() => setShowNotifications(false)} />
        )}
      </MainContent>
    </GameContainer>
  );
};

export default GameLayout; 