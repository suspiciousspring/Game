const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Territory = sequelize.define('Territory', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  
  // Geographic information
  coordinates: {
    type: DataTypes.JSON,
    defaultValue: { x: 0, y: 0 }
  },
  
  // Territory type and characteristics
  type: {
    type: DataTypes.ENUM('urban', 'rural', 'industrial', 'military', 'trading', 'resource'),
    defaultValue: 'urban'
  },
  
  // Territory status
  status: {
    type: DataTypes.ENUM('neutral', 'contested', 'controlled', 'ruined'),
    defaultValue: 'neutral'
  },
  
  // Resources and production as JSON
  resources: {
    type: DataTypes.JSON,
    defaultValue: {
      credits: 0,
      energy: 100,
      materials: 50,
      food: 100,
      technology: 10
    }
  },
  
  // Production rates as JSON
  production: {
    type: DataTypes.JSON,
    defaultValue: {
      credits: 10,
      energy: 5,
      materials: 2,
      food: 3,
      technology: 1
    }
  },
  
  // Population and demographics as JSON
  population: {
    type: DataTypes.JSON,
    defaultValue: {
      total: 1000,
      growth: 0.01,
      happiness: 50,
      loyalty: 50
    }
  },
  
  // Buildings as JSON
  buildings: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Political system as JSON
  government: {
    type: DataTypes.JSON,
    defaultValue: {
      type: 'democracy',
      president: null,
      ministers: [],
      council: [],
      laws: [],
      taxRate: 0.1
    }
  },
  
  // Military and defense as JSON
  military: {
    type: DataTypes.JSON,
    defaultValue: {
      defense: 10,
      troops: 0,
      maxTroops: 100,
      fortifications: 0,
      weapons: 0
    }
  },
  
  // Trade and economy as JSON
  economy: {
    type: DataTypes.JSON,
    defaultValue: {
      gdp: 1000,
      tradeRoutes: [],
      companies: []
    }
  },
  
  // Environmental factors as JSON
  environment: {
    type: DataTypes.JSON,
    defaultValue: {
      pollution: 0,
      radiation: 0,
      weather: 'clear'
    }
  },
  
  // Territory connections as JSON
  connections: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Events and history as JSON
  events: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Territory statistics as JSON
  stats: {
    type: DataTypes.JSON,
    defaultValue: {
      battlesWon: 0,
      battlesLost: 0,
      totalTrade: 0,
      electionsHeld: 0,
      disasters: 0
    }
  },
  
  // Last update timestamp
  lastUpdate: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  
  // Owner reference
  ownerId: {
    type: DataTypes.INTEGER,
    allowNull: true
  }
}, {
  timestamps: true
});

// Instance methods
Territory.prototype.getPower = function() {
  return this.military.defense + this.military.troops + (this.population.total * 0.1);
};

Territory.prototype.getWealth = function() {
  return this.resources.credits + (this.economy.gdp * 0.5) + (this.population.total * 2);
};

Territory.prototype.updateResources = function(hours = 1) {
  Object.keys(this.production).forEach(resource => {
    if (this.resources[resource] !== undefined) {
      this.resources[resource] += this.production[resource] * hours;
    }
  });
  
  // Update population
  this.population.total += this.population.total * this.population.growth * hours;
  
  this.lastUpdate = new Date();
  return this;
};

Territory.prototype.addBuilding = function(buildingType) {
  const building = {
    type: buildingType,
    level: 1,
    efficiency: 1.0,
    lastUpgrade: new Date(),
    workers: 0,
    maxWorkers: 10
  };
  
  this.buildings.push(building);
  return this;
};

Territory.prototype.upgradeBuilding = function(buildingIndex) {
  if (this.buildings[buildingIndex]) {
    this.buildings[buildingIndex].level += 1;
    this.buildings[buildingIndex].lastUpgrade = new Date();
    this.buildings[buildingIndex].maxWorkers += 5;
  }
  return this;
};

// Associations
Territory.associate = (models) => {
  Territory.belongsTo(models.User, { as: 'owner', foreignKey: 'ownerId' });
  Territory.hasMany(models.User, { as: 'residents', foreignKey: 'currentTerritoryId' });
};

module.exports = Territory; 