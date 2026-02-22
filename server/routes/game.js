const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Territory = require('../models/Territory');

// Normalize user.resources; energy is capped by maxEnergy
function getPlayerResources(user) {
  const r = user.resources && typeof user.resources === 'object' ? user.resources : {};
  const maxE = typeof r.maxEnergy === 'number' ? r.maxEnergy : 500;
  const energy = typeof r.energy === 'number' ? Math.min(r.energy, maxE) : 0;
  return {
    credits: typeof r.credits === 'number' ? r.credits : 0,
    energy,
    maxEnergy: maxE,
    food: typeof r.food === 'number' ? r.food : 0,
    technology: typeof r.technology === 'number' ? r.technology : 0,
    influence: typeof r.influence === 'number' ? r.influence : 0,
    lumber: typeof r.lumber === 'number' ? r.lumber : 0,
    supplies: typeof r.supplies === 'number' ? r.supplies : 0,
    essence: typeof r.essence === 'number' ? r.essence : 0
  };
}

function addEnergyCapped(user, amount) {
  const r = getPlayerResources(user);
  const maxE = r.maxEnergy || 500;
  const next = { ...user.resources, energy: Math.min((r.energy || 0) + amount, maxE) };
  user.resources = next;
}

function setPlayerResources(user, resources) {
  const base = getPlayerResources(user);
  const next = { ...base };
  Object.keys(resources).forEach(function (k) {
    next[k] = resources[k];
  });
  user.resources = next; // assign new object so Sequelize detects change
}

function deductResources(user, amounts) {
  const r = getPlayerResources(user);
  const next = {
    ...r,
    credits: Math.max(0, r.credits - (amounts.credits || 0)),
    energy: Math.max(0, r.energy - (amounts.energy || 0)),
    food: Math.max(0, r.food - (amounts.food || 0)),
    influence: Math.max(0, r.influence - (amounts.influence || 0)),
    lumber: Math.max(0, r.lumber - (amounts.lumber || 0)),
    supplies: Math.max(0, r.supplies - (amounts.supplies || 0)),
    essence: Math.max(0, r.essence - (amounts.essence || 0))
  };
  user.resources = next;
  return next;
}

// Territory upkeep: costs CORE energy per territory per day; happiness/loyalty reduce rate
const UPKEEP_ENERGY_PER_TERRITORY_PER_DAY = 5;
function upkeepPerTerritoryPerDay(territory) {
  const pop = territory.population || {};
  const h = Math.max(0, Math.min(100, pop.happiness || 50));
  const l = Math.max(0, Math.min(100, pop.loyalty || 50));
  const modifier = Math.max(0.5, 1 - (h + l) / 200);
  return UPKEEP_ENERGY_PER_TERRITORY_PER_DAY * modifier;
}

async function runTerritoryUpkeep(user) {
  const territories = await Territory.findAll({
    where: { ownerId: user.id },
    order: [['updatedAt', 'DESC']]
  });
  if (territories.length === 0) return;
  const nc = user.nexusCore && typeof user.nexusCore === 'object' ? { ...user.nexusCore } : { level: 1, energy: 0, maxEnergy: 1000 };
  let coreEnergy = nc.energy || 0;
  const now = new Date();
  const lastAt = user.lastTerritoryUpkeepAt ? new Date(user.lastTerritoryUpkeepAt) : now;
  const hoursSince = Math.max(0, (now - lastAt) / (1000 * 60 * 60));
  let need = 0;
  for (const t of territories) {
    need += upkeepPerTerritoryPerDay(t) * (hoursSince / 24);
  }
  need = Math.floor(need);
  if (need <= 0) {
    user.lastTerritoryUpkeepAt = now;
    return;
  }
  let keep = territories.length;
  let totalNeed = need;
  while (keep > 0 && coreEnergy < totalNeed) {
    const dropTerritory = territories[keep - 1];
    totalNeed -= Math.floor(upkeepPerTerritoryPerDay(dropTerritory) * (hoursSince / 24));
    dropTerritory.ownerId = null;
    await dropTerritory.save();
    keep--;
  }
  if (keep > 0 && totalNeed > 0) {
    nc.energy = Math.max(0, (nc.energy || 0) - totalNeed);
    user.nexusCore = nc;
  }
  user.lastTerritoryUpkeepAt = now;
}

// Achievements: id -> { id, name, description }
const ACHIEVEMENT_DEFS = {
  first_territory: { id: 'first_territory', name: 'First Territory', description: 'Claimed your first territory', icon: '🏛️' },
  first_build: { id: 'first_build', name: 'First Build', description: 'Built your first building', icon: '🏗️' },
  core_level_2: { id: 'core_level_2', name: 'Core Growth', description: 'Leveled up your Core to level 2', icon: '⚡' },
  alliance_leader: { id: 'alliance_leader', name: 'Alliance Leader', description: 'Formed an alliance', icon: '⚔️' }
};

function tryUnlockAchievement(user, achievementId) {
  const list = Array.isArray(user.achievements) ? user.achievements : [];
  if (list.includes(achievementId)) return null;
  const def = ACHIEVEMENT_DEFS[achievementId];
  if (!def) return null;
  user.achievements = [...list, achievementId];
  return def;
}

function addStat(user, key, amount) {
  const stats = user.stats && typeof user.stats === 'object' ? { ...user.stats } : {};
  const current = typeof stats[key] === 'number' ? stats[key] : 0;
  stats[key] = current + (typeof amount === 'number' ? amount : 0);
  user.stats = stats;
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

// POST /claim-country (first claim; provinceName = specific province from map click)
router.post('/claim-country', authenticateToken, async (req, res) => {
  try {
    const { countryName: rawCountry, provinceName, adm1Code } = req.body;
    const countryName = normalizeCountryName(rawCountry || '');
    if (!countryName) return res.status(400).json({ message: 'Country name required' });
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.country) return res.status(400).json({ message: 'User already owns a country' });
    
    let province;
    if (adm1Code) {
      province = await Territory.findOne({ where: { adm1Code, ownerId: null } });
    }
    if (!province && provinceName) {
      const provName = String(provinceName).trim();
      province = await Territory.findOne({
        where: { countryName, ownerId: null, [Op.or]: [{ name: `${countryName} - ${provName}` }, { name: provName }] }
      });
      if (!province) {
        province = await Territory.create({
          name: `${countryName} - ${provName}`,
          countryName,
          adm1Code: adm1Code || null,
          type: 'urban',
          status: 'neutral',
          resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
          production: { credits: 18, lumber: 2, supplies: 2, food: 5, technology: 2 },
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
    } else {
      province = await Territory.findOne({ where: { countryName, ownerId: null } });
    }
    
    if (!province) {
      province = await Territory.create({
        name: `${countryName} - Capital`,
        countryName: countryName,
        type: 'urban',
        status: 'neutral',
        resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
        production: { credits: 18, lumber: 2, supplies: 2, food: 5, technology: 2 },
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
    const newAchievement = tryUnlockAchievement(user, 'first_territory');
    addStat(user, 'territoriesCaptured', 1);
    await user.save();

    res.json({
      success: true,
      message: 'Country claimed successfully',
      country: countryName,
      province: province.name,
      provinceId: province.id,
      ...(newAchievement && { newAchievement, achievements: user.achievements })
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

// Normalize country names from Natural Earth / GeoJSON to our backend format
const COUNTRY_ALIASES = {
  'United States of America': 'United States',
  'Russian Federation': 'Russia',
  'Republic of Korea': 'South Korea',
  "Democratic People's Republic of Korea": 'North Korea',
  "Lao People's Democratic Republic": 'Laos',
  "Democratic Republic of the Congo": 'Congo',
  "Republic of the Congo": 'Congo (Brazzaville)',
  "United Republic of Tanzania": 'Tanzania',
  "Côte d'Ivoire": "Cote d'Ivoire",
  "Côte D'Ivoire": "Cote d'Ivoire",
  'Syrian Arab Republic': 'Syria',
  "Iran (Islamic Republic of)": 'Iran',
  'Viet Nam': 'Vietnam',
  'Brunei Darussalam': 'Brunei',
  'Bolivia (Plurinational State of)': 'Bolivia',
  'Venezuela (Bolivarian Republic of)': 'Venezuela',
  "People's Republic of China": 'China',
  "Taiwan Province of China": 'Taiwan',
  'The Bahamas': 'Bahamas',
  'Republic of India': 'India',
  'Kingdom of Norway': 'Norway',
  'Czech Republic': 'Czechia',
  'The Gambia': 'Gambia',
  'Federated States of Micronesia': 'Micronesia',
  'Republic of Moldova': 'Moldova',
  'The former Yugoslav Republic of Macedonia': 'North Macedonia'
};

function normalizeCountryName(name) {
  if (!name || typeof name !== 'string') return name;
  const trimmed = name.trim();
  return COUNTRY_ALIASES[trimmed] || trimmed;
}

// POST /claim-province (claim additional province for a fee); provinceName = specific province to claim
router.post('/claim-province', authenticateToken, async (req, res) => {
  try {
    const { countryName: rawCountry, provinceName, adm1Code } = req.body;
    const countryName = normalizeCountryName(rawCountry || '');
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

    let province;
    if (adm1Code) {
      province = await Territory.findOne({ where: { adm1Code, ownerId: null } });
      if (!province) {
        const existing = await Territory.findOne({ where: { adm1Code } });
        if (existing && existing.ownerId && existing.ownerId !== user.id) {
          return res.status(400).json({ success: false, message: 'Already claimed by another player' });
        }
      }
    }
    if (!province && provinceName) {
      const provName = String(provinceName).trim();
      province = await Territory.findOne({
        where: {
          countryName,
          ownerId: null,
          [Op.or]: [
            { name: `${countryName} - ${provName}` },
            { name: provName }
          ]
        }
      });
      if (!province && adm1Code) {
        const existing = await Territory.findOne({ where: { adm1Code } });
        if (existing && existing.ownerId && existing.ownerId !== user.id) {
          return res.status(400).json({ success: false, message: 'Already claimed by another player' });
        }
      }
      if (!province) {
        province = await Territory.create({
          name: `${countryName} - ${provName}`,
          countryName: countryName,
          adm1Code: adm1Code || null,
          type: 'urban',
          status: 'neutral',
        resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
        production: { credits: 18, lumber: 2, supplies: 2, food: 5, technology: 2 },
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
    } else {
      // No specific province - find first unclaimed in country
      province = await Territory.findOne({ where: { countryName, ownerId: null } });
      if (!province) {
        province = await Territory.create({
          name: `${countryName} - Province ${Math.floor(Math.random() * 1000)}`,
          countryName: countryName,
          type: 'urban',
          status: 'neutral',
resources: { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 },
        production: { credits: 18, lumber: 2, supplies: 2, food: 5, technology: 2 },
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
    }

    // Deduct fee and assign province
    deductResources(user, { credits: FEE });
    province.ownerId = user.id;
    await province.save();
    const newAchievement = tryUnlockAchievement(user, 'first_territory');
    await user.save();

    console.log(`Province ${province.name} claimed by user ${user.id} for ${countryName}`);

    res.json({
      success: true,
      message: 'Province claimed successfully',
      country: countryName,
      province: province.name,
      provinceId: province.id,
      creditsLeft: getPlayerResources(user).credits,
      resources: getPlayerResources(user),
      ...(newAchievement && { newAchievement, achievements: user.achievements })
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

// GET /upkeep-info - territory upkeep from core (for UI)
router.get('/upkeep-info', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const territories = await Territory.findAll({ where: { ownerId: user.id } });
    const nc = user.nexusCore && typeof user.nexusCore === 'object' ? user.nexusCore : { energy: 0, maxEnergy: 1000 };
    let totalPerDay = 0;
    const perTerritory = territories.map(t => {
      const rate = upkeepPerTerritoryPerDay(t);
      totalPerDay += rate;
      return { territoryId: t.id, name: t.name, energyPerDay: Math.round(rate * 10) / 10 };
    });
    res.json({
      energyPerTerritoryPerDayBase: UPKEEP_ENERGY_PER_TERRITORY_PER_DAY,
      totalTerritories: territories.length,
      totalUpkeepPerDay: Math.round(totalPerDay * 10) / 10,
      coreEnergy: (nc.energy != null ? nc.energy : 0),
      coreMaxEnergy: (nc.maxEnergy != null ? nc.maxEnergy : 1000),
      perTerritory
    });
  } catch (error) {
    console.error('Upkeep info error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /provinces-map - all territories for map coloring (id, countryName, name, ownerId)
router.get('/provinces-map', async (req, res) => {
  try {
    const territories = await Territory.findAll({
      attributes: ['id', 'countryName', 'name', 'ownerId', 'adm1Code'],
      raw: true
    });
    const byKey = {};
    for (const t of territories) {
      const c = normalizeCountryName(t.countryName);
      const provPart = t.name.startsWith(`${t.countryName} - `) ? t.name.slice(t.countryName.length + 3) : t.name;
      const rec = { id: t.id, countryName: c, name: t.name, ownerId: t.ownerId };
      if (t.adm1Code) byKey[t.adm1Code] = rec;
      const nameKey = `${c}|${provPart}`;
      byKey[nameKey] = rec;
      if (t.countryName !== c) byKey[`${t.countryName}|${provPart}`] = rec;
    }
    res.json({ provinces: territories, byKey });
  } catch (error) {
    console.error('Provinces map error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /territory/:id - get one territory by id (for viewing own or others')
router.get('/territory/:id', authenticateToken, async (req, res) => {
  try {
    const territory = await Territory.findByPk(req.params.id);
    if (!territory) return res.status(404).json({ message: 'Territory not found' });
    res.json({ territory: territory.toJSON() });
  } catch (error) {
    console.error('Get territory error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /territory-donate - give food/technology to territory to increase happiness/loyalty
router.post('/territory-donate', authenticateToken, async (req, res) => {
  try {
    const { territoryId, food = 0, technology = 0 } = req.body;
    if (!territoryId || (food <= 0 && technology <= 0)) {
      return res.status(400).json({ success: false, message: 'Territory ID and at least one of food/technology required' });
    }

    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const territory = await Territory.findByPk(territoryId);
    if (!territory) return res.status(404).json({ success: false, message: 'Territory not found' });
    if (territory.ownerId !== user.id) {
      return res.status(403).json({ success: false, message: 'You do not own this territory' });
    }

    const playerRes = getPlayerResources(user);
    const foodToGive = Math.min(Math.floor(food) || 0, playerRes.food || 0);
    const techToGive = Math.min(Math.floor(technology) || 0, playerRes.technology || 0);
    if (foodToGive <= 0 && techToGive <= 0) {
      return res.status(400).json({ success: false, message: 'Insufficient food or technology to donate' });
    }

    deductResources(user, { food: foodToGive, technology: techToGive });
    const pop = territory.population || { happiness: 50, loyalty: 50 };
    let happiness = Math.max(0, Math.min(100, pop.happiness || 50));
    let loyalty = Math.max(0, Math.min(100, pop.loyalty || 50));
    if (foodToGive > 0) happiness = Math.min(100, happiness + (foodToGive / 10) * 0.5);
    if (techToGive > 0) loyalty = Math.min(100, loyalty + (techToGive / 10) * 0.5);
    territory.population = { ...pop, happiness: Math.round(happiness * 10) / 10, loyalty: Math.round(loyalty * 10) / 10 };
    await user.save();
    await territory.save();

    res.json({
      success: true,
      message: 'Donated to territory',
      resources: getPlayerResources(user),
      territory: territory.toJSON()
    });
  } catch (error) {
    console.error('Territory donate error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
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

    await runTerritoryUpkeep(user);
    await user.save();
    
    const territories = await Territory.findAll({ where: { ownerId: user.id } });
    if (territories.length === 0) {
      return res.status(400).json({ message: 'You do not own any territories' });
    }
    
    // Gather ALL resources from each territory (territories start at 0, production fills them)
    const gathered = { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 };
    
    for (const territory of territories) {
      const tr = territory.resources || {};
      ['credits', 'lumber', 'supplies', 'food', 'technology'].forEach(key => {
        const amount = Math.floor(tr[key] || 0);
        gathered[key] += amount;
      });
      territory.resources = {
        ...tr,
        credits: 0,
        lumber: 0,
        supplies: 0,
        food: 0,
        technology: 0
      };
      await territory.save();
    }
    
    var playerRes = getPlayerResources(user);
    const toSet = {
      credits: playerRes.credits + gathered.credits,
      lumber: playerRes.lumber + gathered.lumber,
      supplies: playerRes.supplies + gathered.supplies,
      food: playerRes.food + gathered.food,
      technology: playerRes.technology + gathered.technology
    };
    setPlayerResources(user, toSet);
    addStat(user, 'totalEarnings', gathered.credits || 0);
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

// POST /work - earn resources with cooldown (1 hour to favor territory investment)
const WORK_COOLDOWN_MS = 60 * 60 * 1000;
const WORK_REWARDS = { credits: 50, energy: 80, lumber: 10, supplies: 10, essence: 5, food: 15, technology: 8 };

router.post('/work', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    await runTerritoryUpkeep(user);
    await user.save();

    const now = new Date();
    const lastWorked = user.lastWorkedAt ? new Date(user.lastWorkedAt) : null;
    const elapsed = lastWorked ? now - lastWorked : Infinity;

    if (elapsed < WORK_COOLDOWN_MS) {
      const remainingSec = Math.ceil((WORK_COOLDOWN_MS - elapsed) / 1000);
      return res.status(400).json({
        success: false,
        message: `Rest required. Try again in ${remainingSec} seconds.`,
        cooldownRemaining: remainingSec,
        lastWorkedAt: user.lastWorkedAt
      });
    }

    addEnergyCapped(user, WORK_REWARDS.energy);
    const playerRes = getPlayerResources(user);
    const newRes = {
      ...playerRes,
      credits: playerRes.credits + WORK_REWARDS.credits,
      lumber: playerRes.lumber + WORK_REWARDS.lumber,
      supplies: playerRes.supplies + WORK_REWARDS.supplies,
      essence: playerRes.essence + WORK_REWARDS.essence,
      food: playerRes.food + WORK_REWARDS.food,
      technology: playerRes.technology + WORK_REWARDS.technology
    };
    setPlayerResources(user, newRes);
    user.lastWorkedAt = now;
    addStat(user, 'totalEarnings', WORK_REWARDS.credits);
    await user.save();

    res.json({
      success: true,
      message: 'Work complete!',
      earned: WORK_REWARDS,
      resources: getPlayerResources(user),
      nextWorkAt: new Date(now.getTime() + WORK_COOLDOWN_MS)
    });
  } catch (error) {
    console.error('Work error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /work-status - cooldown info
router.get('/work-status', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const now = new Date();
    const lastWorked = user.lastWorkedAt ? new Date(user.lastWorkedAt) : null;
    const elapsed = lastWorked ? now - lastWorked : Infinity;
    const canWork = elapsed >= WORK_COOLDOWN_MS;
    const remainingSec = canWork ? 0 : Math.ceil((WORK_COOLDOWN_MS - elapsed) / 1000);

    res.json({
      canWork,
      lastWorkedAt: user.lastWorkedAt,
      cooldownRemaining: remainingSec,
      rewards: WORK_REWARDS,
      cooldownMinutes: WORK_COOLDOWN_MS / 60000
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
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

    // Building costs (supplies instead of energy for territory buildings)
    const buildingCosts = {
      defense_tower: { credits: 500, lumber: 100, supplies: 50 },
      factory: { credits: 300, lumber: 80, supplies: 40 },
      hospital: { credits: 400, lumber: 60, supplies: 30 },
      research_lab: { credits: 600, lumber: 120, supplies: 80 },
      farm: { credits: 250, lumber: 40, supplies: 20 },
      power_plant: { credits: 800, lumber: 150, supplies: 100 },
      trading_post: { credits: 350, lumber: 50, supplies: 25 },
      barracks: { credits: 450, lumber: 100, supplies: 50 }
    };

    const cost = buildingCosts[buildingType];
    if (!cost) {
      return res.status(400).json({ success: false, message: 'Invalid building type' });
    }

    var playerRes = getPlayerResources(user);
    if (playerRes.credits < cost.credits || playerRes.lumber < (cost.lumber || 0) || playerRes.supplies < (cost.supplies || 0)) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient resources',
        required: cost,
        current: { credits: playerRes.credits, lumber: playerRes.lumber, supplies: playerRes.supplies }
      });
    }

    // Deduct resources (assigns new object so Sequelize persists)
    deductResources(user, cost);

    // Add building to territory
    if (!territory.buildings) territory.buildings = [];
    territory.buildings.push({
      type: buildingType,
      level: 1,
      efficiency: 100,
      builtAt: new Date()
    });

    const newAchievement = tryUnlockAchievement(user, 'first_build');
    await user.save();
    await territory.save();

    res.json({
      success: true,
      message: 'Building constructed successfully',
      resources: getPlayerResources(user),
      building: territory.buildings[territory.buildings.length - 1],
      ...(newAchievement && { newAchievement })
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
      lumber: 50 * building.level,
      supplies: 25 * building.level
    };

    var playerRes = getPlayerResources(user);
    if (playerRes.credits < upgradeCost.credits || playerRes.lumber < upgradeCost.lumber || playerRes.supplies < upgradeCost.supplies) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient resources for upgrade',
        required: upgradeCost,
        current: { credits: playerRes.credits, lumber: playerRes.lumber, supplies: playerRes.supplies }
      });
    }

    deductResources(user, upgradeCost);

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

// POST /core-level-up - single upgrade: level up core (cost scales); core level = player level
router.post('/core-level-up', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const nc = user.nexusCore && typeof user.nexusCore === 'object' ? { ...user.nexusCore } : { level: 1, energy: 0, maxEnergy: 1000 };
    const level = nc.level || 1;
    const maxLevel = 20;
    if (level >= maxLevel) {
      return res.status(400).json({ success: false, message: 'Core already at max level' });
    }

    const cost = {
      essence: 15 * level,
      lumber: 25 * level,
      supplies: 20 * level
    };

    var playerRes = getPlayerResources(user);
    if (playerRes.essence < cost.essence || playerRes.lumber < cost.lumber || playerRes.supplies < cost.supplies) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient resources for core level up',
        required: cost,
        current: { essence: playerRes.essence, lumber: playerRes.lumber, supplies: playerRes.supplies }
      });
    }

    deductResources(user, cost);
    nc.level = level + 1;
    nc.maxEnergy = 1000 + (nc.level - 1) * 500;
    user.nexusCore = nc;
    user.level = nc.level;
    const newAchievementCore = (level === 1) ? tryUnlockAchievement(user, 'core_level_2') : null;
    await user.save();

    res.json({
      success: true,
      message: 'Core leveled up to ' + nc.level,
      resources: getPlayerResources(user),
      nexusCore: { ...nc },
      level: user.level,
      ...(newAchievementCore && { newAchievement: newAchievementCore, achievements: user.achievements })
    });
  } catch (error) {
    console.error('Core level up error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /nexus-core - fetch current user's nexus core (per-user, individual)
router.get('/nexus-core', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const nc = user.nexusCore && typeof user.nexusCore === 'object' ? user.nexusCore : {};
    res.json({
      success: true,
      nexusCore: {
        level: nc.level || 1,
        energy: nc.energy || 0,
        maxEnergy: nc.maxEnergy || 1000
      }
    });
  } catch (error) {
    console.error('Nexus core fetch error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// POST /nexus-energy-action - donate or extract energy from user's own nexus core
router.post('/nexus-energy-action', authenticateToken, async (req, res) => {
  try {
    const { action, amount = 50 } = req.body;
    if (!action || !['donate', 'extract'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Valid action (donate/extract) and amount required' });
    }

    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const nc = user.nexusCore && typeof user.nexusCore === 'object' ? { ...user.nexusCore } : { level: 1, energy: 0, maxEnergy: 1000 };
    let playerRes = getPlayerResources(user);
    let newAchievementCore = null;

    if (action === 'donate') {
      if (playerRes.energy < amount) {
        return res.status(400).json({
          success: false,
          message: 'Insufficient energy',
          required: amount,
          current: playerRes.energy
        });
      }
      if (nc.energy + amount > (nc.maxEnergy || 1000)) {
        return res.status(400).json({
          success: false,
          message: 'Nexus core at max capacity'
        });
      }
      playerRes.energy -= amount;
      nc.energy = (nc.energy || 0) + amount;
      playerRes.influence += Math.floor(amount / 10);
      if (nc.energy >= (nc.maxEnergy || 1000)) {
        nc.level = (nc.level || 1) + 1;
        nc.maxEnergy = 1000 + (nc.level - 1) * 500;
        nc.energy = 0;
        newAchievementCore = tryUnlockAchievement(user, 'core_level_2');
      }
      setPlayerResources(user, playerRes);
      user.nexusCore = nc;
    } else {
      if ((nc.energy || 0) < amount) {
        return res.status(400).json({
          success: false,
          message: 'Insufficient energy in nexus core',
          required: amount,
          current: nc.energy || 0
        });
      }
      nc.energy = (nc.energy || 0) - amount;
      addEnergyCapped(user, amount);
      const afterExtract = getPlayerResources(user);
      const influenceCost = Math.floor(amount / 10);
      afterExtract.influence = Math.max(0, afterExtract.influence - influenceCost);
      setPlayerResources(user, afterExtract);
      user.nexusCore = nc;
    }

    await user.save();

    res.json({
      success: true,
      message: (action === 'donate' ? 'Energy donated' : 'Energy extracted') + ' successfully',
      resources: getPlayerResources(user),
      nexusCore: { ...nc },
      ...(newAchievementCore && { newAchievement: newAchievementCore, achievements: user.achievements })
    });
  } catch (error) {
    console.error('Nexus energy action error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router; 