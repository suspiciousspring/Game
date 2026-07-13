const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Alliance = sequelize.define('Alliance', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      len: [3, 30]
    }
  },
  
  tag: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      len: [2, 5]
    }
  },
  
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },

  flagUrl: {
    type: DataTypes.STRING(512),
    allowNull: true,
    comment: 'URL or path to alliance flag image'
  },
  // Hex color for map (alliance-owned territories)
  color: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  
  // Alliance leadership
  leaderId: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  
  // Alliance members as JSON
  memberList: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Alliance resources and treasury as JSON
  treasury: {
    type: DataTypes.JSON,
    defaultValue: {
      credits: 0,
      energy: 0,
      materials: 0
    }
  },
  
  // Alliance territories as JSON
  territories: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Alliance statistics as JSON
  stats: {
    type: DataTypes.JSON,
    defaultValue: {
      totalMembers: 0,
      totalPower: 0,
      totalTerritories: 0,
      battlesWon: 0,
      battlesLost: 0,
      totalWealth: 0
    }
  },
  
  // Alliance relationships as JSON
  relationships: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Alliance policies and settings as JSON
  policies: {
    type: DataTypes.JSON,
    defaultValue: {
      recruitment: 'invite_only',
      taxRate: 0.05,
      warDeclaration: 'leader_only',
      territorySharing: true
    }
  },
  
  // Alliance announcements and communications as JSON
  announcements: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Alliance achievements and milestones as JSON
  achievements: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  
  // Alliance level and progression
  level: {
    type: DataTypes.INTEGER,
    defaultValue: 1
  },
  experience: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  
  // Alliance status
  status: {
    type: DataTypes.ENUM('active', 'inactive', 'disbanded'),
    defaultValue: 'active'
  }
}, {
  timestamps: true
});

// Instance methods
Alliance.prototype.getTotalPower = function() {
  return this.stats.totalPower;
};

Alliance.prototype.getTotalWealth = function() {
  return this.stats.totalWealth + this.treasury.credits;
};

Alliance.prototype.addMember = function(userId) {
  const existingMember = this.memberList.find(member => member.user === userId);
  if (!existingMember) {
    this.memberList.push({
      user: userId,
      joinedAt: new Date(),
      contribution: 0,
      rank: 'recruit'
    });
    this.stats.totalMembers = this.memberList.length;
  }
  return this;
};

Alliance.prototype.removeMember = function(userId) {
  this.memberList = this.memberList.filter(member => member.user !== userId);
  this.stats.totalMembers = this.memberList.length;
  return this;
};

Alliance.prototype.promoteMember = function(userId, newRank) {
  const member = this.memberList.find(member => member.user === userId);
  if (member) {
    member.rank = newRank;
  }
  return this;
};

Alliance.prototype.addTerritory = function(territoryId) {
  if (!this.territories.includes(territoryId)) {
    this.territories.push(territoryId);
    this.stats.totalTerritories = this.territories.length;
  }
  return this;
};

Alliance.prototype.removeTerritory = function(territoryId) {
  this.territories = this.territories.filter(id => id !== territoryId);
  this.stats.totalTerritories = this.territories.length;
  return this;
};

Alliance.prototype.updateStats = function() {
  // This would be called periodically to update alliance statistics
  // based on member activities and territory control
  return this;
};

// Associations
Alliance.associate = (models) => {
  Alliance.belongsTo(models.User, { as: 'leader', foreignKey: 'leaderId' });
  Alliance.hasMany(models.User, { as: 'allianceMembers', foreignKey: 'allianceId' });
};

module.exports = Alliance; 