const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const War = sequelize.define('War', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  warType: {
    type: DataTypes.ENUM('player', 'alliance'),
    defaultValue: 'player',
    allowNull: false
  },
  // Player war: both user ids set; alliance ids null
  attackerId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  defenderId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  // Alliance war: both alliance ids set; user ids null
  attackerAllianceId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  defenderAllianceId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  // Peace: both sides must accept (players for player war; alliance leaders for alliance war)
  attackerPeaceAccepted: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  defenderPeaceAccepted: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  status: {
    type: DataTypes.ENUM('active', 'ended'),
    defaultValue: 'active'
  },
  declaredAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  timestamps: true
});

War.associate = (models) => {
  War.belongsTo(models.User, { foreignKey: 'attackerId', as: 'attacker' });
  War.belongsTo(models.User, { foreignKey: 'defenderId', as: 'defender' });
  War.belongsTo(models.Alliance, { foreignKey: 'attackerAllianceId', as: 'attackerAlliance' });
  War.belongsTo(models.Alliance, { foreignKey: 'defenderAllianceId', as: 'defenderAlliance' });
};

module.exports = War;
