const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Territory = require('../models/Territory');

// JWT auth middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Access token required' });
  jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key', (err, decoded) => {
    if (err) return res.status(403).json({ message: 'Invalid token' });
    req.userId = decoded.userId;
    next();
  });
};

// POST /claim-country
router.post('/claim-country', authenticateToken, async (req, res) => {
  try {
    const { countryName } = req.body;
    if (!countryName) return res.status(400).json({ message: 'Country name required' });
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.country) return res.status(400).json({ message: 'User already owns a country' });
    
    // First, try to find an existing unclaimed province
    let province = await Territory.findOne({ where: { countryName, ownerId: null } });
    
    // If no province exists, create one for this country
    if (!province) {
      province = await Territory.create({
        name: `${countryName} - Capital`,
        countryName: countryName,
        type: 'urban',
        status: 'neutral',
        resources: { credits: 100, energy: 100, materials: 50, food: 100, technology: 10 },
        production: { credits: 10, energy: 5, materials: 2, food: 5, technology: 1 },
        population: { total: 1000, growth: 0.02, happiness: 50, loyalty: 50 },
        government: { type: 'democracy', president: null, ministers: [], council: [], laws: [], taxRate: 0.1 },
        military: { defense: 10, troops: 0, maxTroops: 50, fortifications: 0, weapons: 0 },
        economy: { gdp: 500, tradeRoutes: [], companies: [] },
        environment: { pollution: 0, radiation: 0, weather: 'clear' },
        connections: [],
        events: [],
        stats: { battlesWon: 0, battlesLost: 0, totalTrade: 0, electionsHeld: 0, disasters: 0 },
        lastUpdate: new Date(),
        ownerId: null
      });
    }
    
    // Assign province to user
    province.ownerId = user.id;
    await province.save();
    user.country = countryName;
    user.currentTerritoryId = province.id;
    await user.save();
    
    res.json({ 
      success: true,
      message: 'Country claimed successfully', 
      country: countryName, 
      province: province.name 
    });
  } catch (error) {
    console.error('Claim country error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Server error while claiming country',
      error: error.message 
    });
  }
});

// POST /claim-province (claim additional province for a fee)
router.post('/claim-province', authenticateToken, async (req, res) => {
  try {
    const { countryName } = req.body;
    const FEE = 500; // credits
    if (!countryName) return res.status(400).json({ message: 'Country name required' });
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!user.resources || user.resources.credits === undefined) {
      return res.status(400).json({ message: 'User has no credits resource' });
    }
    if (user.resources.credits < FEE) {
      return res.status(400).json({ message: 'Not enough credits to claim a province' });
    }
    
    // Find the first unclaimed province of the country
    let province = await Territory.findOne({ where: { countryName, ownerId: null } });
    
    // If no province exists, create one for this country
    if (!province) {
      province = await Territory.create({
        name: `${countryName} - Province ${Math.floor(Math.random() * 1000)}`,
        countryName: countryName,
        type: 'urban',
        status: 'neutral',
        resources: { credits: 50, energy: 75, materials: 25, food: 75, technology: 5 },
        production: { credits: 5, energy: 3, materials: 1, food: 3, technology: 1 },
        population: { total: 500, growth: 0.015, happiness: 45, loyalty: 45 },
        government: { type: 'democracy', president: null, ministers: [], council: [], laws: [], taxRate: 0.08 },
        military: { defense: 5, troops: 0, maxTroops: 25, fortifications: 0, weapons: 0 },
        economy: { gdp: 250, tradeRoutes: [], companies: [] },
        environment: { pollution: 0, radiation: 0, weather: 'clear' },
        connections: [],
        events: [],
        stats: { battlesWon: 0, battlesLost: 0, totalTrade: 0, electionsHeld: 0, disasters: 0 },
        lastUpdate: new Date(),
        ownerId: null
      });
    }
    
    // Deduct fee and assign province
    user.resources.credits -= FEE;
    province.ownerId = user.id;
    await province.save();
    await user.save();
    
    res.json({ 
      success: true,
      message: 'Province claimed successfully', 
      country: countryName, 
      province: province.name, 
      creditsLeft: user.resources.credits 
    });
  } catch (error) {
    console.error('Claim province error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Server error while claiming province',
      error: error.message 
    });
  }
});

// GET /my-provinces - get all provinces owned by the user
router.get('/my-provinces', authenticateToken, async (req, res) => {
  try {
    const provinces = await Territory.findAll({ where: { ownerId: req.userId } });
    res.json({ provinces });
  } catch (error) {
    console.error('Get my provinces error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /country-provinces/:countryName - get all provinces of a country
router.get('/country-provinces/:countryName', async (req, res) => {
  try {
    const { countryName } = req.params;
    const provinces = await Territory.findAll({ where: { countryName } });
    res.json({ provinces });
  } catch (error) {
    console.error('Get country provinces error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /gather-resources
router.post('/gather-resources', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!user.country) return res.status(400).json({ message: 'User does not own a country' });
    const territory = await Territory.findOne({ where: { name: user.country, ownerId: user.id } });
    if (!territory) return res.status(404).json({ message: 'Territory not found or not owned by user' });
    // Gather resources from territory
    const gathered = { ...territory.production };
    // Add to user resources
    const userResources = { ...user.resources };
    Object.keys(gathered).forEach(key => {
      userResources[key] = (userResources[key] || 0) + (gathered[key] || 0);
    });
    user.resources = userResources;
    await user.save();
    res.json({ message: 'Resources gathered', resources: user.resources });
  } catch (error) {
    console.error('Gather resources error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router; 