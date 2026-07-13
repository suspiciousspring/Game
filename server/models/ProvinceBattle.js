const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ProvinceBattle = sequelize.define('ProvinceBattle', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  territoryId: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  warId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  initiatorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    comment: 'User who started the siege; wins province on attacker victory'
  },
  attackerDamage: {
    type: DataTypes.FLOAT,
    defaultValue: 0
  },
  defenderDamage: {
    type: DataTypes.FLOAT,
    defaultValue: 0
  },
  startedAt: {
    type: DataTypes.DATE,
    allowNull: false
  },
  endsAt: {
    type: DataTypes.DATE,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('active', 'resolved'),
    defaultValue: 'active'
  },
  winnerSide: {
    type: DataTypes.ENUM('attacker', 'defender'),
    allowNull: true
  },
  /** Track distinct user ids who struck each side — used for allied strike bonuses */
  contributorsMeta: {
    type: DataTypes.JSON,
    defaultValue: { attackerIds: [], defenderIds: [] }
  }
}, {
  timestamps: true
});

ProvinceBattle.associate = (models) => {
  ProvinceBattle.belongsTo(models.Territory, { foreignKey: 'territoryId', as: 'territory' });
  ProvinceBattle.belongsTo(models.War, { foreignKey: 'warId', as: 'war' });
  ProvinceBattle.belongsTo(models.User, { foreignKey: 'initiatorId', as: 'initiator' });
};

module.exports = ProvinceBattle;
