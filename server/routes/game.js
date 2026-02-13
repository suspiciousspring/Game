const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Territory = require('../models/Territory');

// Normalize user.resources so missing/undefined values are 0 (prevents "undefined >= cost" from passing)
function getPlayerResources(user) {
  const r = user.resources && typeof user.resources === 'object' ? user.resources : {};
  return {
    credits: typeof r.credits === 'number' ? r.credits : 0,
    energy: typeof r.energy === 'number' ? r.energy : 0,
    materials: typeof r.materials === 'number' ? r.materials : 0,
    food: typeof r.food === 'number' ? r.food : 0,
    technology: typeof r.technology === 'number' ? r.technology : 0,
    influence: typeof r.influence === 'number' ? r.influence : 0
  };
}

function setPlayerResources(user, resources) {
  if (!user.resources || typeof user.resources !== 'object') user.resources = {};
  Object.keys(resources).forEach(function (k) {
    user.resources[k] = resources[k];
  });
}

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
      province: province.name,
      provinceId: province.id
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
    if (!countryName) {
      return res.status(400).json({ 
        success: false,
        message: 'Country name required' 
      });
    }
    const user = await User.findByPk(req.userId);
    if (!user) {
      return res.status(404).json({ 
        success: false,
        message: 'User not found' 
      });
    }
    var playerRes = getPlayerResources(user);
    if (playerRes.credits < FEE) {
      return res.status(400).json({
        success: false,
        message: 'Not enough credits to claim a province',
        required: FEE,
        current: playerRes.credits
      });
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
    playerRes.credits -= FEE;
    setPlayerResources(user, playerRes);
    province.ownerId = user.id;
    await province.save();
    await user.save();
    
    console.log(`Province ${province.name} claimed by user ${user.id} for ${countryName}`);
    
    res.json({
      success: true,
      message: 'Province claimed successfully',
      country: countryName,
      province: province.name,
      provinceId: province.id,
      creditsLeft: playerRes.credits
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
    
    // Get all territories owned by the user
    const territories = await Territory.findAll({ where: { ownerId: user.id } });
    if (territories.length === 0) {
      return res.status(400).json({ message: 'You do not own any territories' });
    }
    
    // Gather resources from all owned territories
    const gathered = { credits: 0, energy: 0, materials: 0, food: 0, technology: 0 };
    
    for (const territory of territories) {
      // Collect 10% of current resources from each territory
      Object.keys(gathered).forEach(key => {
        if (territory.resources && territory.resources[key] !== undefined) {
          const amount = Math.floor(territory.resources[key] * 0.1);
          gathered[key] += amount;
          territory.resources[key] -= amount;
        }
      });
      
      await territory.save();
    }
    
    var playerRes = getPlayerResources(user);
    Object.keys(gathered).forEach(function (k) {
      playerRes[k] = (playerRes[k] || 0) + gathered[k];
    });
    setPlayerResources(user, playerRes);
    await user.save();

    res.json({
      message: 'Resources gathered successfully',
      resources: getPlayerResources(user),
      gathered: gathered
    });
  } catch (error) {
    console.error('Gather resources error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// POST /build-building
router.post('/build-building', authenticateToken, async (req, res) => {
  try {
    const { territoryId, buildingType } = req.body;
    if (!territoryId || !buildingType) {
      return res.status(400).json({ success: false, message: 'Territory ID and building type required' });
    }

    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const territory = await Territory.findByPk(territoryId);
    if (!territory) return res.status(404).json({ success: false, message: 'Territory not found' });

    if (territory.ownerId !== user.id) {
      return res.status(403).json({ success: false, message: 'You do not own this territory' });
    }

    // Building costs
    const buildingCosts = {
      defense_tower: { credits: 500, materials: 100, energy: 50 },
      factory: { credits: 300, materials: 80, energy: 40 },
      hospital: { credits: 400, materials: 60, energy: 30 },
      research_lab: { credits: 600, materials: 120, energy: 80 },
      farm: { credits: 250, materials: 40, energy: 20 },
      power_plant: { credits: 800, materials: 150, energy: 100 },
      trading_post: { credits: 350, materials: 50, energy: 25 },
      barracks: { credits: 450, materials: 100, energy: 50 }
    };

    const cost = buildingCosts[buildingType];
    if (!cost) {
      return res.status(400).json({ success: false, message: 'Invalid building type' });
    }

    // Check if user has enough resources
    if (!user.resources) user.resources = {};
    if (user.resources.credits < cost.credits || 
        user.resources.materials < cost.materials || 
        user.resources.energy < cost.energy) {
      return res.status(400).json({ 
        success: false, 
        message: 'Insufficient resources',
        required: cost,
        current: {
          credits: user.resources.credits || 0,
          materials: user.resources.materials || 0,
          energy: user.resources.energy || 0
        }
      });
    }

    // Deduct resources
    user.resources.credits -= cost.credits;
    user.resources.materials -= cost.materials;
    user.resources.energy -= cost.energy;

    // Add building to territory
    if (!territory.buildings) territory.buildings = [];
    territory.buildings.push({
      type: buildingType,
      level: 1,
      efficiency: 100,
      builtAt: new Date()
    });

    await user.save();
    await territory.save();

    res.json({
      success: true,
      message: 'Building constructed successfully',
      resources: getPlayerResources(user),
      building: territory.buildings[territory.buildings.length - 1]
    });
  } catch (error) {
    console.error('Build building error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// POST /upgrade-building
router.post('/upgrade-building', authenticateToken, async (req, res) => {
  try {
    const { territoryId, buildingIndex } = req.body;
    if (territoryId === undefined || buildingIndex === undefined) {
      return res.status(400).json({ success: false, message: 'Territory ID and building index required' });
    }

    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const territory = await Territory.findByPk(territoryId);
    if (!territory) return res.status(404).json({ success: false, message: 'Territory not found' });

    if (territory.ownerId !== user.id) {
      return res.status(403).json({ success: false, message: 'You do not own this territory' });
    }

    if (!territory.buildings || !territory.buildings[buildingIndex]) {
      return res.status(400).json({ success: false, message: 'Building not found' });
    }

    const building = territory.buildings[buildingIndex];
    const upgradeCost = {
      credits: 200 * building.level,
      materials: 50 * building.level,
      energy: 25 * building.level
    };

    var playerRes = getPlayerResources(user);
    if (playerRes.credits < upgradeCost.credits || playerRes.materials < upgradeCost.materials || playerRes.energy < upgradeCost.energy) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient resources for upgrade',
        required: upgradeCost,
        current: { credits: playerRes.credits, materials: playerRes.materials, energy: playerRes.energy }
      });
    }

    playerRes.credits -= upgradeCost.credits;
    playerRes.materials -= upgradeCost.materials;
    playerRes.energy -= upgradeCost.energy;
    setPlayerResources(user, playerRes);

    // Upgrade building
    building.level += 1;
    building.efficiency = Math.min(building.efficiency + 5, 100);

    await user.save();
    await territory.save();

    res.json({
      success: true,
      message: 'Building upgraded successfully',
      resources: getPlayerResources(user),
      building: building
    });
  } catch (error) {
    console.error('Upgrade building error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// POST /nexus-upgrade
router.post('/nexus-upgrade', authenticateToken, async (req, res) => {
  try {
    const { upgradeId } = req.body;
    if (!upgradeId) {
      return res.status(400).json({ success: false, message: 'Upgrade ID required' });
    }

    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    // Upgrade costs (stored in user's nexus data or calculated)
    const upgradeCosts = {
      energy_capacity: { credits: 200, influence: 10 },
      energy_regen: { credits: 150, influence: 5 },
      influence_boost: { credits: 300, influence: 15 },
      global_range: { credits: 250, influence: 12 }
    };

    const cost = upgradeCosts[upgradeId];
    if (!cost) {
      return res.status(400).json({ success: false, message: 'Invalid upgrade ID' });
    }

    var playerRes = getPlayerResources(user);
    if (playerRes.credits < cost.credits || (cost.influence && playerRes.influence < cost.influence)) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient resources for upgrade',
        required: cost,
        current: { credits: playerRes.credits, influence: playerRes.influence }
      });
    }

    playerRes.credits -= cost.credits;
    if (cost.influence) playerRes.influence -= cost.influence;
    setPlayerResources(user, playerRes);

    await user.save();

    res.json({
      success: true,
      message: 'Nexus upgrade completed',
      resources: getPlayerResources(user)
    });
  } catch (error) {
    console.error('Nexus upgrade error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// POST /nexus-energy-action
router.post('/nexus-energy-action', authenticateToken, async (req, res) => {
  try {
    const { action, amount = 50 } = req.body;
    if (!action || !['donate', 'extract'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Valid action (donate/extract) and amount required' });
    }

    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    var playerRes = getPlayerResources(user);
    if (action === 'donate') {
      if (playerRes.energy < amount) {
        return res.status(400).json({
          success: false,
          message: 'Insufficient energy',
          required: amount,
          current: playerRes.energy
        });
      }
      playerRes.energy -= amount;
      playerRes.influence += Math.floor(amount / 10);
    } else if (action === 'extract') {
      playerRes.energy += amount;
    }
    setPlayerResources(user, playerRes);

    await user.save();

    res.json({
      success: true,
      message: (action === 'donate' ? 'Energy donated' : 'Energy extracted') + ' successfully',
      resources: getPlayerResources(user)
    });
  } catch (error) {
    console.error('Nexus energy action error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router; 