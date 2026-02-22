const User = require('../models/User');
const Territory = require('../models/Territory');
const Alliance = require('../models/Alliance');

class GameManager {
  constructor(io) {
    this.io = io;
    this.nexusCore = {
      level: 1,
      energy: 0,
      maxEnergy: 1000,
      influence: 0,
      globalEvents: [],
      activeEffects: []
    };
    this.gameState = {
      phase: 'peace', // peace, war, crisis
      globalTime: new Date(),
      activeEvents: [],
      weatherPatterns: []
    };
    this.updateInterval = null;
  }

  async initialize() {
    console.log('Initializing Territory Rush Game Manager...');
    
    // Start game update loop
    this.startUpdateLoop();
    
    // Initialize world if empty
    await this.initializeWorld();
    
    // Start global events
    this.startGlobalEvents();
    
    console.log('Game Manager initialized successfully');
  }

  startUpdateLoop() {
    // Update game state every 5 minutes
    this.updateInterval = setInterval(async () => {
      await this.updateGameState();
    }, 5 * 60 * 1000);
  }

  async updateGameState() {
    try {
      // Update all territories: production fills territory storage only (users gather via Gather button)
      const territories = await Territory.findAll();
      for (const territory of territories) {
        territory.updateResources(1/12); // 5 minutes = 1/12 hour
        await territory.save();
      }

      // Update Nexus Core
      this.updateNexusCore();

      // Check for global events
      await this.checkGlobalEvents();

      // Broadcast updates to all connected clients
      this.io.emit('gameStateUpdate', {
        nexusCore: this.nexusCore,
        gameState: this.gameState,
        timestamp: new Date()
      });

    } catch (error) {
      console.error('Error updating game state:', error);
    }
  }

  updateNexusCore() {
    // Nexus Core regenerates energy over time
    if (this.nexusCore.energy < this.nexusCore.maxEnergy) {
      this.nexusCore.energy += 10;
      if (this.nexusCore.energy > this.nexusCore.maxEnergy) {
        this.nexusCore.energy = this.nexusCore.maxEnergy;
        // Level up when core reaches full energy
        this.nexusCore.level = (this.nexusCore.level || 1) + 1;
        this.nexusCore.maxEnergy = 1000 + (this.nexusCore.level - 1) * 500;
        this.nexusCore.energy = 0;
      }
    }

    // Process active effects
    this.nexusCore.activeEffects = this.nexusCore.activeEffects.filter(effect => {
      if (effect.expiresAt < new Date()) {
        return false; // Remove expired effects
      }
      return true;
    });
  }

  async checkGlobalEvents() {
    const now = new Date();
    
    // Random global events
    if (Math.random() < 0.1) { // 10% chance every 5 minutes
      await this.triggerGlobalEvent();
    }

    // Weather changes
    if (Math.random() < 0.05) { // 5% chance every 5 minutes
      this.changeWeather();
    }
  }

  async triggerGlobalEvent() {
    const events = [
      {
        type: 'radiation_storm',
        name: 'Radiation Storm',
        description: 'A massive radiation storm sweeps across the wasteland, affecting all territories.',
        duration: 2, // hours
        effects: {
          population: -0.1,
          production: -0.2,
          health: -10
        }
      },
      {
        type: 'resource_boom',
        name: 'Resource Discovery',
        description: 'New resource deposits have been discovered, increasing production across all territories.',
        duration: 3,
        effects: {
          production: 0.3,
          credits: 500
        }
      },
      {
        type: 'alliance_challenge',
        name: 'Alliance Challenge',
        description: 'A special challenge has been issued to all alliances. Rewards await the victors.',
        duration: 4,
        effects: {
          experience: 100,
          influence: 20
        }
      },
      {
        type: 'nexus_surge',
        name: 'Nexus Core Surge',
        description: 'The Nexus Core is experiencing a power surge, providing enhanced benefits to all players.',
        duration: 1,
        effects: {
          energy: 50,
          production: 0.5
        }
      }
    ];

    const event = events[Math.floor(Math.random() * events.length)];
    event.triggeredAt = new Date();
    event.expiresAt = new Date(Date.now() + event.duration * 60 * 60 * 1000);

    this.gameState.activeEvents.push(event);
    this.nexusCore.globalEvents.push(event);

    // Apply event effects to all territories
    await this.applyGlobalEvent(event);

    // Notify all players
    this.io.emit('globalEvent', event);

    console.log(`Global event triggered: ${event.name}`);
  }

  async applyGlobalEvent(event) {
    const territories = await Territory.findAll();
    
    for (const territory of territories) {
      // Apply population effects
      if (event.effects.population) {
        territory.population.total += territory.population.total * event.effects.population;
      }

      // Apply production effects
      if (event.effects.production) {
        Object.keys(territory.production).forEach(resource => {
          territory.production[resource] += territory.production[resource] * event.effects.production;
        });
      }

      // Apply resource effects
      if (event.effects.credits) {
        territory.resources.credits += event.effects.credits;
      }

      await territory.save();
    }
  }

  changeWeather() {
    const weatherTypes = ['clear', 'storm', 'radioactive', 'toxic'];
    const newWeather = weatherTypes[Math.floor(Math.random() * weatherTypes.length)];
    
    this.gameState.weatherPatterns.push({
      type: newWeather,
      startedAt: new Date(),
      duration: Math.floor(Math.random() * 3) + 1 // 1-3 hours
    });

    this.io.emit('weatherChange', {
      type: newWeather,
      startedAt: new Date()
    });
  }

  async initializeWorld() {
    // Check if territories exist
    const territoryCount = await Territory.count();
    
    if (territoryCount === 0) {
      console.log('Initializing world with default territories...');
      
      const defaultTerritories = [
        {
          name: 'Nexus City',
          countryName: 'Nexus',
          coordinates: { x: 0, y: 0 },
          type: 'urban',
          status: 'controlled',
          resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
          production: { credits: 18, lumber: 2, supplies: 2, food: 5, technology: 2 },
          population: { total: 5000, growth: 0.02, happiness: 75, loyalty: 80 }
        },
        {
          name: 'Iron Forge',
          countryName: 'Nexus',
          coordinates: { x: 2, y: 1 },
          type: 'industrial',
          status: 'neutral',
          resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
          production: { credits: 22, lumber: 3, supplies: 3, food: 3, technology: 2 },
          population: { total: 3000, growth: 0.015, happiness: 60, loyalty: 65 }
        },
        {
          name: 'Green Valley',
          countryName: 'Nexus',
          coordinates: { x: -1, y: 2 },
          type: 'rural',
          status: 'neutral',
          resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
          production: { credits: 15, lumber: 2, supplies: 2, food: 10, technology: 1 },
          population: { total: 2000, growth: 0.01, happiness: 70, loyalty: 70 }
        },
        {
          name: 'Tech Hub',
          countryName: 'Nexus',
          coordinates: { x: 1, y: -1 },
          type: 'trading',
          status: 'neutral',
          resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
          production: { credits: 25, lumber: 2, supplies: 2, food: 4, technology: 5 },
          population: { total: 4000, growth: 0.018, happiness: 80, loyalty: 75 }
        },
        {
          name: 'Military Base Alpha',
          countryName: 'Nexus',
          coordinates: { x: -2, y: 0 },
          type: 'military',
          status: 'neutral',
          resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
          production: { credits: 18, lumber: 3, supplies: 3, food: 4, technology: 2 },
          population: { total: 1500, growth: 0.008, happiness: 55, loyalty: 90 }
        }
      ];

      for (const territoryData of defaultTerritories) {
        await Territory.create(territoryData);
      }

      console.log(`Created ${defaultTerritories.length} default territories`);
    }
  }

  startGlobalEvents() {
    // Schedule periodic global events
    setInterval(() => {
      if (Math.random() < 0.3) { // 30% chance every hour
        this.triggerGlobalEvent();
      }
    }, 60 * 60 * 1000); // Every hour
  }

  // Combat system
  async initiateCombat(attackerId, defenderId, territoryId) {
    try {
      const attacker = await User.findByPk(attackerId);
      const defender = await User.findByPk(defenderId);
      const territory = await Territory.findByPk(territoryId);

      if (!attacker || !defender || !territory) {
        throw new Error('Invalid combat participants');
      }

      // Calculate combat power
      const attackerPower = attacker.getCombatPower();
      const defenderPower = defender.getCombatPower() + territory.military.defense;

      // Add random factor
      const attackerRoll = Math.random() * 0.4 + 0.8; // 0.8 to 1.2
      const defenderRoll = Math.random() * 0.4 + 0.8;

      const finalAttackerPower = attackerPower * attackerRoll;
      const finalDefenderPower = defenderPower * defenderRoll;

      const attackerWins = finalAttackerPower > finalDefenderPower;

      // Update statistics
      if (attackerWins) {
        attacker.stats.battlesWon += 1;
        defender.stats.battlesLost += 1;
        
        // Territory capture logic
        if (territory.status === 'neutral' || territory.status === 'controlled') {
          territory.status = 'controlled';
          territory.ownerId = attackerId;
          // Add territory to attacker's owned territories
          attacker.ownedTerritories = [...(attacker.ownedTerritories || []), territoryId];
        }
      } else {
        attacker.stats.battlesLost += 1;
        defender.stats.battlesWon += 1;
      }

      await attacker.save();
      await defender.save();
      await territory.save();

      // Notify players
      this.io.to(attackerId.toString()).emit('combatResult', {
        won: attackerWins,
        territoryId: territoryId,
        attackerPower: finalAttackerPower,
        defenderPower: finalDefenderPower
      });

      this.io.to(defenderId.toString()).emit('combatResult', {
        won: !attackerWins,
        territoryId: territoryId,
        attackerPower: finalAttackerPower,
        defenderPower: finalDefenderPower
      });

      return {
        attackerWins,
        attackerPower: finalAttackerPower,
        defenderPower: finalDefenderPower,
        territoryId
      };

    } catch (error) {
      console.error('Combat error:', error);
      throw error;
    }
  }

  // Nexus Core interaction
  async interactWithNexusCore(userId, action, amount) {
    const user = await User.findByPk(userId);
    if (!user) throw new Error('User not found');

    switch (action) {
      case 'donate_energy':
        if (user.resources.energy >= amount && this.nexusCore.energy + amount <= this.nexusCore.maxEnergy) {
          user.resources.energy -= amount;
          this.nexusCore.energy += amount;
          user.resources.influence = (user.resources.influence || 0) + Math.floor(amount / 10);
          await user.save();
          const leveledUp = this.nexusCore.energy >= this.nexusCore.maxEnergy;
          if (leveledUp) {
            this.nexusCore.level = (this.nexusCore.level || 1) + 1;
            this.nexusCore.maxEnergy = 1000 + (this.nexusCore.level - 1) * 500;
            this.nexusCore.energy = 0;
          }
          return {
            success: true,
            message: 'Energy donated to Nexus Core',
            nexusCore: { ...this.nexusCore },
            resources: user.resources
          };
        }
        break;

      case 'extract_energy':
        if (this.nexusCore.energy >= amount) {
          this.nexusCore.energy -= amount;
          user.resources.energy = (user.resources.energy || 0) + amount;
          const influenceCost = Math.floor(amount / 10);
          user.resources.influence = Math.max(0, (user.resources.influence || 0) - influenceCost);
          await user.save();
          return {
            success: true,
            message: 'Energy extracted from Nexus Core',
            nexusCore: { ...this.nexusCore },
            resources: user.resources
          };
        }
        break;

      case 'influence_global_event':
        if (user.resources.influence >= amount) {
          user.resources.influence -= amount;
          this.nexusCore.influence += amount;
          await user.save();
          return { success: true, message: 'Influence used to affect global events' };
        }
        break;
    }

    return { success: false, message: 'Invalid action or insufficient resources' };
  }

  // Get current game state
  getGameState() {
    return {
      nexusCore: this.nexusCore,
      gameState: this.gameState,
      timestamp: new Date()
    };
  }

  // Cleanup on shutdown
  cleanup() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }
  }
}

module.exports = GameManager; 