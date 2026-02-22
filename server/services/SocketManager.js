const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Territory = require('../models/Territory');
const Alliance = require('../models/Alliance');

class SocketManager {
  constructor(io, gameManager) {
    this.io = io;
    this.gameManager = gameManager;
    this.connectedUsers = new Map(); // socketId -> userId
    this.userSockets = new Map(); // userId -> socketId
  }

  initialize() {
    this.io.on('connection', (socket) => {
      console.log(`New socket connection: ${socket.id}`);
      
      // Authenticate user
      socket.on('authenticate', async (token) => {
        try {
          const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
          const user = await User.findByPk(decoded.userId);
          
          if (user) {
            this.connectedUsers.set(socket.id, user.id);
            this.userSockets.set(user.id.toString(), socket.id);
            
            // Update user online status
            user.isOnline = true;
            user.lastActive = new Date();
            await user.save();
            
            // Join user to their territory room
            if (user.currentTerritoryId) {
              socket.join(`territory_${user.currentTerritoryId}`);
            }
            
            // Join user to their own room for personal updates
            socket.join(`user_${user.id}`);
            
            // Join user to their alliance room
            if (user.allianceId) {
              socket.join(`alliance_${user.allianceId}`);
            }
            
            // Send initial game state
            socket.emit('authenticated', {
              user: {
                id: user.id,
                username: user.username,
                level: user.level,
                career: user.career,
                resources: user.resources,
                currentTerritoryId: user.currentTerritoryId
              },
              gameState: this.gameManager.getGameState()
            });
            
            // Notify other users in the same territory
            if (user.currentTerritoryId) {
              socket.to(`territory_${user.currentTerritoryId}`).emit('playerJoined', {
                userId: user.id,
                username: user.username,
                level: user.level
              });
            }
            
            console.log(`User ${user.username} authenticated`);
          } else {
            socket.emit('authenticationError', { message: 'User not found' });
          }
        } catch (error) {
          socket.emit('authenticationError', { message: 'Invalid token' });
        }
      });

      // Territory movement
      socket.on('moveToTerritory', async (territoryId) => {
        const userId = this.connectedUsers.get(socket.id);
        if (!userId) return;

        try {
          const user = await User.findByPk(userId);
          const territory = await Territory.findByPk(territoryId);
          
          if (!user || !territory) {
            socket.emit('error', { message: 'Invalid territory or user' });
            return;
          }

          // Leave current territory room
          if (user.currentTerritoryId) {
            socket.leave(`territory_${user.currentTerritoryId}`);
            socket.to(`territory_${user.currentTerritoryId}`).emit('playerLeft', {
              userId: user.id,
              username: user.username
            });
          }

          // Join new territory room
          socket.join(`territory_${territoryId}`);
          user.currentTerritoryId = territoryId;
          await user.save();

          // Notify other players in the new territory
          socket.to(`territory_${territoryId}`).emit('playerJoined', {
            userId: user.id,
            username: user.username,
            level: user.level
          });

          socket.emit('territoryChanged', {
            territory: {
              id: territory.id,
              name: territory.name,
              type: territory.type,
              resources: territory.resources,
              population: territory.population
            }
          });

        } catch (error) {
          socket.emit('error', { message: 'Failed to move to territory' });
        }
      });

      // Resource collection
      socket.on('collectResources', async () => {
        const userId = this.connectedUsers.get(socket.id);
        if (!userId) return;

        try {
          const user = await User.findByPk(userId);
          if (!user.currentTerritoryId) {
            socket.emit('error', { message: 'Not in a territory' });
            return;
          }

          const territory = await Territory.findByPk(user.currentTerritoryId);
          if (!territory) {
            socket.emit('error', { message: 'Territory not found' });
            return;
          }

          // Calculate collection based on user skills and territory type
          const collectionMultiplier = this.calculateCollectionMultiplier(user, territory);
          
          const tr = territory.resources || {};
          const collected = {
            credits: Math.floor((tr.credits || 0) * 0.1 * collectionMultiplier),
            energy: Math.floor((tr.energy || 0) * 0.1 * collectionMultiplier),
            lumber: Math.floor((tr.lumber || 0) * 0.1 * collectionMultiplier),
            supplies: Math.floor((tr.supplies || 0) * 0.1 * collectionMultiplier)
          };

          user.resources = user.resources || {};
          user.resources.credits = (user.resources.credits || 0) + collected.credits;
          const maxE = typeof user.resources.maxEnergy === 'number' ? user.resources.maxEnergy : 500;
          user.resources.energy = Math.min((user.resources.energy || 0) + collected.energy, maxE);
          user.resources.lumber = (user.resources.lumber || 0) + collected.lumber;
          user.resources.supplies = (user.resources.supplies || 0) + collected.supplies;

          territory.resources = territory.resources || {};
          territory.resources.credits = Math.max(0, (tr.credits || 0) - collected.credits);
          territory.resources.energy = Math.max(0, (tr.energy || 0) - collected.energy);
          territory.resources.lumber = Math.max(0, (tr.lumber || 0) - collected.lumber);
          territory.resources.supplies = Math.max(0, (tr.supplies || 0) - collected.supplies);

          const expGain = Math.floor((collected.credits + collected.energy + (collected.lumber || 0) + (collected.supplies || 0)) * 0.1);
          const levelUp = user.addExperience(expGain);

          await user.save();
          await territory.save();

          socket.emit('resourcesCollected', {
            collected,
            experience: expGain,
            levelUp: levelUp.leveledUp,
            newLevel: levelUp.newLevel
          });

        } catch (error) {
          socket.emit('error', { message: 'Failed to collect resources' });
        }
      });

      // Building construction
      socket.on('buildStructure', async (buildingType) => {
        const userId = this.connectedUsers.get(socket.id);
        if (!userId) return;

        try {
          const user = await User.findByPk(userId);
          if (!user.currentTerritoryId) {
            socket.emit('error', { message: 'Not in a territory' });
            return;
          }

          const territory = await Territory.findByPk(user.currentTerritoryId);
          if (!territory) {
            socket.emit('error', { message: 'Territory not found' });
            return;
          }

          // Check if user owns the territory or has permission
          if (territory.ownerId !== user.id) {
            socket.emit('error', { message: 'No permission to build in this territory' });
            return;
          }

          const costs = this.getBuildingCosts(buildingType);
          const r = user.resources || {};
          if ((r.credits || 0) < costs.credits || (r.lumber || 0) < (costs.lumber || 0) || (r.energy || 0) < costs.energy) {
            socket.emit('error', { message: 'Insufficient resources' });
            return;
          }

          user.resources = user.resources || {};
          user.resources.credits = (user.resources.credits || 0) - costs.credits;
          user.resources.lumber = Math.max(0, (user.resources.lumber || 0) - (costs.lumber || 0));
          user.resources.energy = Math.max(0, (user.resources.energy || 0) - costs.energy);

          // Add building to territory
          territory.addBuilding(buildingType);

          await user.save();
          await territory.save();

          socket.emit('structureBuilt', {
            buildingType,
            costs,
            territory: {
              id: territory.id,
              buildings: territory.buildings
            }
          });

          // Notify other players in the territory
          socket.to(`territory_${territory.id}`).emit('structureBuiltByOther', {
            buildingType,
            builder: user.username
          });

        } catch (error) {
          socket.emit('error', { message: 'Failed to build structure' });
        }
      });

      // Combat initiation
      socket.on('initiateCombat', async (targetUserId, territoryId) => {
        const attackerId = this.connectedUsers.get(socket.id);
        if (!attackerId) return;

        try {
          const result = await this.gameManager.initiateCombat(attackerId, targetUserId, territoryId);
          
          // Notify both players
          const attackerSocket = this.userSockets.get(attackerId.toString());
          const defenderSocket = this.userSockets.get(targetUserId);
          
          if (attackerSocket) {
            this.io.to(attackerSocket).emit('combatResult', result);
          }
          
          if (defenderSocket) {
            this.io.to(defenderSocket).emit('combatResult', result);
          }

        } catch (error) {
          socket.emit('error', { message: 'Combat failed' });
        }
      });

      // Nexus Core interaction
      socket.on('nexusCoreAction', async (action, amount) => {
        const userId = this.connectedUsers.get(socket.id);
        if (!userId) return;

        try {
          const result = await this.gameManager.interactWithNexusCore(userId, action, amount);
          socket.emit('nexusCoreResult', result);
        } catch (error) {
          socket.emit('error', { message: 'Nexus Core interaction failed' });
        }
      });

      // Chat messages
      socket.on('chatMessage', async (message) => {
        const userId = this.connectedUsers.get(socket.id);
        if (!userId) return;

        try {
          const user = await User.findByPk(userId);
          const chatData = {
            userId: user.id,
            username: user.username,
            message: message.text,
            timestamp: new Date(),
            type: message.type || 'territory' // territory, alliance, global
          };

          // Broadcast based on message type
          switch (message.type) {
            case 'territory':
              if (user.currentTerritoryId) {
                this.io.to(`territory_${user.currentTerritoryId}`).emit('chatMessage', chatData);
              }
              break;
            case 'alliance':
              if (user.allianceId) {
                this.io.to(`alliance_${user.allianceId}`).emit('chatMessage', chatData);
              }
              break;
            case 'global':
              this.io.emit('chatMessage', chatData);
              break;
          }

        } catch (error) {
          socket.emit('error', { message: 'Failed to send message' });
        }
      });

      // Disconnect handling
      socket.on('disconnect', async () => {
        const userId = this.connectedUsers.get(socket.id);
        if (userId) {
          try {
            const user = await User.findByPk(userId);
            if (user) {
              user.isOnline = false;
              user.lastActive = new Date();
              await user.save();

              // Notify other players
              if (user.currentTerritoryId) {
                socket.to(`territory_${user.currentTerritoryId}`).emit('playerLeft', {
                  userId: user.id,
                  username: user.username
                });
              }
            }

            this.connectedUsers.delete(socket.id);
            this.userSockets.delete(userId.toString());
            
            console.log('User ' + (user && user.username ? user.username : 'Unknown') + ' disconnected');
          } catch (error) {
            console.error('Error handling disconnect:', error);
          }
        }
      });
    });
  }

  calculateCollectionMultiplier(user, territory) {
    let multiplier = 1.0;
    
    // Career bonuses
    switch (user.career) {
      case 'entrepreneur':
        multiplier += 0.2;
        break;
      case 'trader':
        multiplier += 0.1;
        break;
    }
    
    // Skill bonuses
    multiplier += (user.skills.economics - 1) * 0.05;
    multiplier += (user.skills.survival - 1) * 0.03;
    
    // Territory type bonuses
    switch (territory.type) {
      case 'resource':
        multiplier += 0.3;
        break;
      case 'industrial':
        multiplier += 0.2;
        break;
    }
    
    return Math.max(0.5, multiplier);
  }

  getBuildingCosts(buildingType) {
    const costs = {
      factory: { credits: 500, lumber: 100, energy: 50 },
      farm: { credits: 300, lumber: 50, energy: 20 },
      power_plant: { credits: 800, lumber: 150, energy: 100 },
      research_lab: { credits: 1000, lumber: 200, energy: 80 },
      military_base: { credits: 1200, lumber: 300, energy: 120 },
      trading_post: { credits: 600, lumber: 80, energy: 40 },
      hospital: { credits: 700, lumber: 120, energy: 60 },
      school: { credits: 400, lumber: 60, energy: 30 }
    };
    return costs[buildingType] || { credits: 0, lumber: 0, energy: 0 };
  }
}

module.exports = SocketManager; 