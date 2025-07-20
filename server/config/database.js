const { Sequelize } = require('sequelize');

// Initialize database
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: './database.sqlite',
  logging: false
});

module.exports = { sequelize }; 