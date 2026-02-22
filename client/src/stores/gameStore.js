import create from 'zustand';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useAuthStore } from './authStore';

const useGameStore = create((set, get) => ({
  socket: null,
  isConnected: false,
  gameState: {
    nexusCore: {
      energy: 1000,
      maxEnergy: 1000,
      influence: 0,
      globalEvents: [],
      activeEffects: []
    },
    gameState: {
      phase: 'peace',
      globalTime: new Date(),
      activeEvents: [],
      weatherPatterns: []
    }
  },
  currentTerritory: null,
  territories: [],
  players: [],
  alliances: [],
  chat: {
    territory: [],
    alliance: [],
    global: []
  },
  notifications: [],
  provincesInvalidated: false,

  invalidateProvinces: () => set({ provincesInvalidated: true }),
  clearProvincesInvalidated: () => set({ provincesInvalidated: false }),

  // Initialize game connection
  initializeGame: async () => {
    const { token, getApiBaseUrl } = useAuthStore.getState();
    if (!token) return;
    const apiUrl = getApiBaseUrl ? getApiBaseUrl() : (process.env.REACT_APP_API_URL || 'http://localhost:5000/api');
    const socketUrl = apiUrl.replace(/\/api\/?$/, '') || 'http://localhost:5000';

    const socket = io(socketUrl, {
      auth: { token }
    });

    socket.on('connect', () => {
      console.log('Connected to game server');
      set({ isConnected: true });
      
      // Authenticate with the server
      socket.emit('authenticate', token);
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from game server');
      set({ isConnected: false });
    });

    socket.on('authenticated', (data) => {
      console.log('Game authenticated:', data);
      set({ 
        gameState: data.gameState,
        currentTerritory: data.user.currentTerritory
      });
      
      // Update user in auth store
      useAuthStore.getState().updateUser(data.user);
    });

    socket.on('resourcesUpdated', (data) => {
      // Update user resources when they accumulate
      useAuthStore.getState().updateUser({
        resources: data.resources
      });
    });

    socket.on('gameStateUpdate', (gameState) => {
      set({ gameState });
      
      // If game state includes user resources, update them
      if (gameState.userResources) {
        useAuthStore.getState().updateUser({
          resources: gameState.userResources
        });
      }
    });

    socket.on('globalEvent', (event) => {
      toast(`🌍 Global Event: ${event.name}`, {
        description: event.description,
        duration: 8000,
        icon: '⚡'
      });
      
      set(state => ({
        gameState: {
          ...state.gameState,
          gameState: {
            ...state.gameState.gameState,
            activeEvents: [...state.gameState.gameState.activeEvents, event]
          }
        }
      }));
    });

    socket.on('weatherChange', (weather) => {
      toast(`🌦️ Weather Change: ${weather.type}`, {
        duration: 5000
      });
    });

    socket.on('playerJoined', (player) => {
      toast(`${player.username} joined the territory`, {
        duration: 3000
      });
      
      set(state => ({
        players: [...state.players.filter(p => p.userId !== player.userId), player]
      }));
    });

    socket.on('playerLeft', (player) => {
      toast(`${player.username} left the territory`, {
        duration: 3000
      });
      
      set(state => ({
        players: state.players.filter(p => p.userId !== player.userId)
      }));
    });

    socket.on('territoryChanged', (data) => {
      set({ currentTerritory: data.territory });
      toast(`Moved to ${data.territory.name}`, {
        duration: 3000
      });
    });

    socket.on('resourcesCollected', (data) => {
      const { collected, experience, levelUp, newLevel } = data;
      
      toast.success(`Resources collected! +${collected.credits} credits, +${collected.energy} energy, +${collected.lumber ?? 0} lumber, +${collected.supplies ?? 0} supplies`, {
        duration: 4000
      });
      
      if (levelUp) {
        toast.success(`🎉 Level Up! You are now level ${newLevel}`, {
          duration: 6000
        });
      }
      
      const u = useAuthStore.getState().user;
      const r = (u && u.resources) || {};
      const maxE = typeof r.maxEnergy === 'number' ? r.maxEnergy : 500;
      const newEnergy = Math.min((r.energy ?? 0) + (collected.energy ?? 0), maxE);
      useAuthStore.getState().updateUser({
        resources: {
          credits: (r.credits ?? 0) + (collected.credits ?? 0),
          energy: newEnergy,
          lumber: (r.lumber ?? 0) + (collected.lumber ?? 0),
          supplies: (r.supplies ?? 0) + (collected.supplies ?? 0)
        }
      });
    });

    socket.on('structureBuilt', (data) => {
      toast.success(`🏗️ ${data.buildingType} built successfully!`, {
        duration: 4000
      });
    });

    socket.on('combatResult', (result) => {
      const { attackerWins, attackerPower, defenderPower } = result;
      
      if (attackerWins) {
        toast.success(`⚔️ Victory! Your power: ${Math.round(attackerPower)} vs ${Math.round(defenderPower)}`, {
          duration: 5000
        });
      } else {
        toast.error(`💀 Defeat! Your power: ${Math.round(attackerPower)} vs ${Math.round(defenderPower)}`, {
          duration: 5000
        });
      }
    });

    socket.on('nexusCoreResult', (result) => {
      if (result.success) {
        toast.success(result.message, {
          duration: 4000
        });
      } else {
        toast.error(result.message, {
          duration: 4000
        });
      }
    });

    socket.on('chatMessage', (message) => {
      set(state => ({
        chat: {
          ...state.chat,
          [message.type]: [...state.chat[message.type], message]
        }
      }));
    });

    socket.on('error', (error) => {
      toast.error(error.message, {
        duration: 4000
      });
    });

    set({ socket });
  },

  // Disconnect from game
  disconnectGame: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
      set({ socket: null, isConnected: false });
    }
  },

  // Move to territory
  moveToTerritory: (territoryId) => {
    const { socket } = get();
    if (socket && get().isConnected) {
      socket.emit('moveToTerritory', territoryId);
    }
  },

  // Collect resources
  collectResources: () => {
    const { socket } = get();
    if (socket && get().isConnected) {
      socket.emit('collectResources');
    }
  },

  // Build structure
  buildStructure: (buildingType) => {
    const { socket } = get();
    if (socket && get().isConnected) {
      socket.emit('buildStructure', buildingType);
    }
  },

  // Initiate combat
  initiateCombat: (targetUserId, territoryId) => {
    const { socket } = get();
    if (socket && get().isConnected) {
      socket.emit('initiateCombat', targetUserId, territoryId);
    }
  },

  // Nexus Core interaction
  nexusCoreAction: (action, amount) => {
    const { socket } = get();
    if (socket && get().isConnected) {
      socket.emit('nexusCoreAction', action, amount);
    }
  },

  // Send chat message
  sendChatMessage: (message, type = 'territory') => {
    const { socket } = get();
    if (socket && get().isConnected) {
      socket.emit('chatMessage', { text: message, type });
    }
  },

  // Update territories
  updateTerritories: (territories) => {
    set({ territories });
  },

  // Update alliances
  updateAlliances: (alliances) => {
    set({ alliances });
  },

  // Add notification (timestamp for "time ago" in Notifications tab)
  addNotification: (notification) => {
    set(state => ({
      notifications: [{ id: Date.now(), timestamp: new Date().toISOString(), ...notification }, ...state.notifications].slice(0, 100)
    }));
  },

  // Remove notification
  removeNotification: (id) => {
    set(state => ({
      notifications: state.notifications.filter(n => n.id !== id)
    }));
  },

  // Clear all notifications
  clearNotifications: () => {
    set({ notifications: [] });
  },

  // Get Nexus Core state
  getNexusCore: () => {
    return get().gameState.nexusCore;
  },

  // Get current weather
  getCurrentWeather: () => {
    const weatherPatterns = get().gameState.gameState.weatherPatterns;
    if (weatherPatterns.length === 0) return 'clear';
    
    const currentWeather = weatherPatterns[weatherPatterns.length - 1];
    const now = new Date();
    const weatherStart = new Date(currentWeather.startedAt);
    const weatherEnd = new Date(weatherStart.getTime() + currentWeather.duration * 60 * 60 * 1000);
    
    if (now >= weatherStart && now <= weatherEnd) {
      return currentWeather.type;
    }
    
    return 'clear';
  },

  // Get active global events
  getActiveEvents: () => {
    return get().gameState.gameState.activeEvents.filter(event => {
      const now = new Date();
      const eventEnd = new Date(event.expiresAt);
      return now <= eventEnd;
    });
  }
}));

export { useGameStore }; 