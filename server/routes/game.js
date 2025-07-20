const express = require('express');
const router = express.Router();

// Get game state
router.get('/state', (req, res) => {
  res.json({
    message: 'Game state endpoint',
    timestamp: new Date().toISOString()
  });
});

// Get territories
router.get('/territories', (req, res) => {
  res.json({
    message: 'Territories endpoint',
    timestamp: new Date().toISOString()
  });
});

// Get alliances
router.get('/alliances', (req, res) => {
  res.json({
    message: 'Alliances endpoint',
    timestamp: new Date().toISOString()
  });
});

module.exports = router; 