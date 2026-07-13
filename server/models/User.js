const { DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');
const { sequelize } = require('../config/database');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  username: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      len: [3, 20]
    }
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      len: [6, 100]
    }
  },
  avatar: {
    type: DataTypes.STRING,
    defaultValue: 'default-avatar.png'
  },
  
  // Character progression
  level: {
    type: DataTypes.INTEGER,
    defaultValue: 1
  },
  experience: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  
  // Career path and skills
  career: {
    type: DataTypes.ENUM('soldier', 'entrepreneur', 'trader', 'politician'),
    defaultValue: 'soldier'
  },
  
  // Skills as JSON
  skills: {
    type: DataTypes.JSON,
    defaultValue: {
      combat: 1,
      leadership: 1,
      diplomacy: 1,
      economics: 1,
      technology: 1,
      survival: 1
    }
  },
  
  // Character traits as JSON
  traits: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Resources as JSON (lumber=buildings, supplies=territories, essence=player stats; energy capped by maxEnergy)
  resources: {
    type: DataTypes.JSON,
    defaultValue: {
      credits: 2000,
      energy: 200,
      maxEnergy: 500,
      food: 150,
      technology: 25,
      influence: 20,
      lumber: 50,
      supplies: 50,
      essence: 25
    }
  },
  
  // Territory and position
  currentTerritoryId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  
  // Country ownership (geographic first-claim country)
  country: {
    type: DataTypes.STRING,
    allowNull: true
  },

  // Display "country name" for map/territories (separate from username)
  countryName: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  // Hex color for map (e.g. #00d4ff)
  countryColor: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  
  // Political positions as JSON
  politicalPositions: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Combat stats as JSON
  combatStats: {
    type: DataTypes.JSON,
    defaultValue: {
      attack: 10,
      defense: 10,
      health: 100,
      maxHealth: 100,
      energy: 50,
      maxEnergy: 50
    }
  },
  
  // Alliance and faction info
  allianceId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  faction: {
    type: DataTypes.ENUM('neutral', 'rebel', 'loyalist', 'merchant'),
    defaultValue: 'neutral'
  },
  
  // Game state
  isOnline: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  lastActive: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  
  // Work cooldown (when player last worked)
  lastWorkedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },

  // Last time territory upkeep was run (core energy deducted)
  lastTerritoryUpkeepAt: {
    type: DataTypes.DATE,
    allowNull: true
  },

  // Per-user nexus core (individual, not shared)
  nexusCore: {
    type: DataTypes.JSON,
    defaultValue: {
      level: 1,
      energy: 0,
      maxEnergy: 1000
    }
  },

  // Settings as JSON
  settings: {
    type: DataTypes.JSON,
    defaultValue: {
      notifications: true,
      privacy: 'alliance'
    }
  },
  
  // Statistics as JSON
  stats: {
    type: DataTypes.JSON,
    defaultValue: {
      battlesWon: 0,
      battlesLost: 0,
      territoriesCaptured: 0,
      electionsWon: 0,
      totalEarnings: 0,
      timePlayed: 0
    }
  },

  // Achievements (array of unlocked achievement ids)
  achievements: {
    type: DataTypes.JSON,
    defaultValue: []
  },

  // Combat weapons inventory (used in province battles during war)
  weapons: {
    type: DataTypes.JSON,
    defaultValue: {
      rifle: 0,
      artillery: 0,
      missile: 0
    }
  },

  /** Builds over time (0–100). High dissent lets distant / landless players open sieges vs valid war targets */
  dissent: {
    type: DataTypes.FLOAT,
    defaultValue: 0
  },
  lastDissentTickAt: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  timestamps: true,
  hooks: {
    beforeCreate: async (user) => {
      if (user.password) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password')) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
    }
  }
});

// Instance methods
User.prototype.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

User.prototype.getTotalSkillPoints = function() {
  return Object.values(this.skills).reduce((sum, skill) => sum + skill, 0);
};

User.prototype.getCombatPower = function() {
  return this.combatStats.attack + this.combatStats.defense + (this.skills.combat * 5);
};

User.prototype.addExperience = function(amount) {
  this.experience += amount;
  
  // Simple leveling system
  const newLevel = Math.floor(this.experience / 1000) + 1;
  if (newLevel > this.level) {
    this.level = newLevel;
    return { leveledUp: true, newLevel };
  }
  
  return { leveledUp: false };
};

// Associations
User.associate = (models) => {
  User.belongsTo(models.Territory, { as: 'currentTerritory', foreignKey: 'currentTerritoryId' });
  User.belongsTo(models.Alliance, { as: 'alliance', foreignKey: 'allianceId' });
  User.hasMany(models.Territory, { as: 'ownedTerritories', foreignKey: 'ownerId' });
  if (models.War) {
    User.hasMany(models.War, { as: 'warsAsAttacker', foreignKey: 'attackerId' });
    User.hasMany(models.War, { as: 'warsAsDefender', foreignKey: 'defenderId' });
  }
};

module.exports = User; 