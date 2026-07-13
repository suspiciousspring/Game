const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { Op } = require('sequelize');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Territory = require('../models/Territory');
const Alliance = require('../models/Alliance');
const War = require('../models/War');
const ProvinceBattle = require('../models/ProvinceBattle');
const { isAllianceNameAllowed } = require('../config/allianceBlacklist');

// --- War & province battles (24h resolution; energy + weapons) ---
const BATTLE_DURATION_MS = 24 * 60 * 60 * 1000;
const ENERGY_ATTACK_COST = 10;
const DAMAGE_PER_ENERGY_BLOCK = 8;
const WEAPON_DEFS = {
  rifle: { damage: 28, price: 250, label: 'Rifle' },
  artillery: { damage: 52, price: 600, label: 'Artillery' },
  missile: { damage: 85, price: 1500, label: 'Missile' }
};

const DISSENT_REMOTE_SIEGE_MIN = 34;
const PROXIMITY_BEACHHEAD_MAX = 140;
const PROXIMITY_DAMAGE_BONUS_SCALE = 180;
const PROXIMITY_DAMAGE_BONUS_CAP = 0.22;
const DISSENT_REMOTE_SIEGE_SPEND = 28;

function normalizeContributors(meta) {
  const m = meta && typeof meta === 'object' ? meta : {};
  const a = Array.isArray(m.attackerIds) ? m.attackerIds : [];
  const d = Array.isArray(m.defenderIds) ? m.defenderIds : [];
  return { attackerIds: [...new Set(a)], defenderIds: [...new Set(d)] };
}

function coordDistanceXY(coordsA, coordsB) {
  const ax = Number(coordsA && coordsA.x) || 0;
  const ay = Number(coordsA && coordsA.y) || 0;
  const bx = Number(coordsB && coordsB.x) || 0;
  const by = Number(coordsB && coordsB.y) || 0;
  if ((ax === 0 && ay === 0) || (bx === 0 && by === 0)) return null;
  return Math.hypot(ax - bx, ay - by);
}

function minProximityDistanceKm(ownedTerritories, targetTerritory) {
  let min = null;
  for (const o of ownedTerritories) {
    const d = coordDistanceXY(o.coordinates, targetTerritory.coordinates);
    if (d == null) continue;
    min = min == null ? d : Math.min(min, d);
  }
  return min;
}

/** Opening a siege requires regional reach (same geographic country claim), proximity, or enough dissent (+ spend if bypass). */
async function evaluateSiegeLaunch(user, territory) {
  tickUserDissent(user);
  const owned = await Territory.findAll({
    where: { ownerId: user.id },
    attributes: ['id', 'coordinates', 'countryName']
  });

  const targetCountry = (territory.countryName || '').trim();
  for (const o of owned) {
    const ocn = (o.countryName || '').trim();
    if (ocn && targetCountry && ocn === targetCountry) {
      return { ok: true, via: 'same_country', dissentCost: 0 };
    }
  }

  const minD = owned.length ? minProximityDistanceKm(owned, territory) : null;
  if (minD !== null && minD <= PROXIMITY_BEACHHEAD_MAX) {
    return { ok: true, via: 'proximity', dissentCost: 0 };
  }

  const d = typeof user.dissent === 'number' ? user.dissent : 0;
  if (d >= DISSENT_REMOTE_SIEGE_MIN) {
    return { ok: true, via: 'dissent', dissentCost: DISSENT_REMOTE_SIEGE_SPEND };
  }

  return {
    ok: false,
    via: 'blocked',
    dissent: d,
    needDissent: DISSENT_REMOTE_SIEGE_MIN,
    hints: owned.length === 0
      ? 'No provinces — dissent must reach ' + DISSENT_REMOTE_SIEGE_MIN + ' to open distant sieges.'
      : 'Hold a province in the same geo country as the target, have one nearby, or raise dissent.'
  };
}

async function proximityDamageMultiplier(attackerId, territory) {
  const owned = await Territory.findAll({
    where: { ownerId: attackerId },
    attributes: ['coordinates']
  });
  const minD = owned.length ? minProximityDistanceKm(owned, territory) : null;
  if (minD == null) return { mult: 1, label: '' };
  const bonus = PROXIMITY_DAMAGE_BONUS_CAP * Math.max(0, 1 - Math.min(1, minD / PROXIMITY_DAMAGE_BONUS_SCALE));
  return { mult: 1 + bonus, label: bonus > 0.01 ? 'proximity+' : '' };
}

async function allianceStrikeMultiplier(sideUserIds, currentUserAllianceId) {
  if (!currentUserAllianceId || !sideUserIds || sideUserIds.length < 2) return { mult: 1, mates: 0 };
  const users = await User.findAll({
    where: { id: [...new Set(sideUserIds)] },
    attributes: ['id', 'allianceId']
  });
  const mates = users.filter((u) => u.allianceId === currentUserAllianceId).length;
  if (mates < 2) return { mult: 1, mates: 0 };
  const bump = Math.min(0.12, 0.04 * (mates - 1));
  return { mult: 1 + bump, mates };
}

function normalizeWeapons(w) {
  const o = w && typeof w === 'object' ? w : {};
  return {
    rifle: Math.max(0, Math.floor(Number(o.rifle) || 0)),
    artillery: Math.max(0, Math.floor(Number(o.artillery) || 0)),
    missile: Math.max(0, Math.floor(Number(o.missile) || 0))
  };
}

async function findActivePlayerWarBetween(userIdA, userIdB) {
  return War.findOne({
    where: {
      warType: 'player',
      status: 'active',
      [Op.or]: [
        { attackerId: userIdA, defenderId: userIdB },
        { attackerId: userIdB, defenderId: userIdA }
      ]
    }
  });
}

async function findActiveAllianceWarBetween(allianceIdA, allianceIdB) {
  if (!allianceIdA || !allianceIdB || allianceIdA === allianceIdB) return null;
  return War.findOne({
    where: {
      warType: 'alliance',
      status: 'active',
      [Op.or]: [
        { attackerAllianceId: allianceIdA, defenderAllianceId: allianceIdB },
        { attackerAllianceId: allianceIdB, defenderAllianceId: allianceIdA }
      ]
    }
  });
}

async function getDefenderUserIds(territory) {
  if (territory.ownerId) return [territory.ownerId];
  if (territory.allianceOwnerId) {
    const al = await Alliance.findByPk(territory.allianceOwnerId);
    const list = al && Array.isArray(al.memberList) ? al.memberList : [];
    return list.map((m) => m.user).filter(Boolean);
  }
  return [];
}

/** Active war (player or alliance) that lets attackerId siege this territory */
async function userAtWarOnTerritory(attackerId, territory) {
  const defenderIds = await getDefenderUserIds(territory);
  const attacker = await User.findByPk(attackerId, { attributes: ['id', 'allianceId'] });
  for (const d of defenderIds) {
    if (d === attackerId) continue;
    const w = await findActivePlayerWarBetween(attackerId, d);
    if (w) return w;
  }
  if (attacker && attacker.allianceId) {
    if (territory.allianceOwnerId) {
      const w = await findActiveAllianceWarBetween(attacker.allianceId, territory.allianceOwnerId);
      if (w) return w;
    }
    for (const d of defenderIds) {
      const du = await User.findByPk(d, { attributes: ['allianceId'] });
      if (du && du.allianceId) {
        const w = await findActiveAllianceWarBetween(attacker.allianceId, du.allianceId);
        if (w) return w;
      }
    }
  }
  return null;
}

async function getUserBattleRole(userId, territory) {
  if (territory.ownerId === userId) return 'defender';
  if (territory.allianceOwnerId) {
    const al = await Alliance.findByPk(territory.allianceOwnerId);
    const members = al && Array.isArray(al.memberList) ? al.memberList.map((m) => m.user) : [];
    if (members.includes(userId)) return 'defender';
  }

  const user = await User.findByPk(userId, { attributes: ['id', 'allianceId'] });
  if (!user) return null;

  const defenderIds = await getDefenderUserIds(territory);
  for (const d of defenderIds) {
    if (d === userId) continue;
    const w = await findActivePlayerWarBetween(userId, d);
    if (w) return 'attacker';
  }

  if (user.allianceId && territory.allianceOwnerId) {
    const aw = await findActiveAllianceWarBetween(user.allianceId, territory.allianceOwnerId);
    if (aw && user.allianceId !== territory.allianceOwnerId) return 'attacker';
  }
  if (user.allianceId && territory.ownerId) {
    const owner = await User.findByPk(territory.ownerId, { attributes: ['allianceId'] });
    if (owner && owner.allianceId) {
      const aw = await findActiveAllianceWarBetween(user.allianceId, owner.allianceId);
      if (aw && user.allianceId !== owner.allianceId) return 'attacker';
    }
  }
  return null;
}

async function finishWarWithPeaceTreaty(war) {
  const activeBattles = await ProvinceBattle.findAll({ where: { warId: war.id, status: 'active' } });
  for (const b of activeBattles) {
    await resolveOneProvinceBattle(b);
  }
  war.status = 'ended';
  war.attackerPeaceAccepted = false;
  war.defenderPeaceAccepted = false;
  await war.save();
}

async function resolveOneProvinceBattle(battle) {
  const territory = await Territory.findByPk(battle.territoryId);
  const aD = Number(battle.attackerDamage) || 0;
  const dD = Number(battle.defenderDamage) || 0;
  // Ties go to defender (province stays with holder)
  const winnerSide = aD > dD ? 'attacker' : 'defender';

  battle.status = 'resolved';
  battle.winnerSide = winnerSide;
  await battle.save();

  if (!territory) return { winnerSide };

  const loserIds = await getDefenderUserIds(territory);

  if (winnerSide === 'attacker') {
    const initiator = await User.findByPk(battle.initiatorId);
    const prevOwnedCount = initiator ? await Territory.count({ where: { ownerId: initiator.id } }) : 0;
    if (initiator) {
      addStat(initiator, 'battlesWon', 1);
      addStat(initiator, 'territoriesCaptured', 1);
    }
    for (const lid of loserIds) {
      const lu = await User.findByPk(lid);
      if (lu) addStat(lu, 'battlesLost', 1);
    }
    territory.ownerId = battle.initiatorId;
    territory.allianceOwnerId = null;
    territory.mandateAllianceId = null;
    await territory.save();
    if (initiator) {
      if (prevOwnedCount === 0) initiator.dissent = 0;
      else initiator.dissent = Math.max(0, (typeof initiator.dissent === 'number' ? initiator.dissent : 0) - 20);
      await initiator.save();
    }
  } else if (winnerSide === 'defender') {
    const initiator = await User.findByPk(battle.initiatorId);
    if (initiator) addStat(initiator, 'battlesLost', 1);
    const primary = loserIds[0];
    if (primary) {
      const lu = await User.findByPk(primary);
      if (lu) addStat(lu, 'battlesWon', 1);
    }
  }

  return { winnerSide, territoryId: territory.id };
}

async function resolveExpiredProvinceBattles() {
  const now = new Date();
  const expired = await ProvinceBattle.findAll({
    where: { status: 'active', endsAt: { [Op.lte]: now } }
  });
  for (const b of expired) {
    await resolveOneProvinceBattle(b);
  }
}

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
  alliance_joined: { id: 'alliance_joined', name: 'Alliance Member', description: 'Joined an alliance', icon: '⚔️' },
  territories_1: { id: 'territories_1', name: 'Landowner', description: 'Claimed 1 territory', icon: '🏛️' },
  territories_5: { id: 'territories_5', name: 'Expansion', description: 'Claimed 5 territories', icon: '🗺️' },
  territories_10: { id: 'territories_10', name: 'Regional Power', description: 'Claimed 10 territories', icon: '🏰' },
  territories_50: { id: 'territories_50', name: 'Continental', description: 'Claimed 50 territories', icon: '🌍' },
  territories_100: { id: 'territories_100', name: 'Empire', description: 'Claimed 100 territories', icon: '👑' }
};
// Core level achievements: core_level_2 .. core_level_20
for (let i = 2; i <= 20; i++) {
  ACHIEVEMENT_DEFS['core_level_' + i] = {
    id: 'core_level_' + i,
    name: 'Core Level ' + i,
    description: 'Upgraded Core to level ' + i,
    icon: '⚡'
  };
}

function tryUnlockAchievement(user, achievementId) {
  const list = Array.isArray(user.achievements) ? user.achievements : [];
  if (list.includes(achievementId)) return null;
  const def = ACHIEVEMENT_DEFS[achievementId];
  if (!def) return null;
  user.achievements = [...list, achievementId];
  return def;
}

function tryUnlockTerritoryAchievements(user) {
  const list = Array.isArray(user.achievements) ? user.achievements : [];
  const captured = user.stats && typeof user.stats.territoriesCaptured === 'number' ? user.stats.territoriesCaptured : 0;
  for (const count of [1, 5, 10, 50, 100]) {
    const id = 'territories_' + count;
    if (list.includes(id)) continue;
    if (captured >= count) {
      user.achievements = [...list, id];
      list.push(id);
    }
  }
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
          ownerId: null,
          allianceOwnerId: null
        });
      }
    } else {
      province = await Territory.findOne({ where: { ...unclaimedWhereCountry, countryName } });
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
        ownerId: null,
        allianceOwnerId: null
      });
    }
    
    // Assign province to user (first claim is always personal)
    province.ownerId = user.id;
    province.allianceOwnerId = null;
    await province.save();
    user.country = countryName;
    user.currentTerritoryId = province.id;
    const newAchievement = tryUnlockAchievement(user, 'first_territory');
    addStat(user, 'territoriesCaptured', 1);
    tryUnlockTerritoryAchievements(user);
    await user.save();

    const territoryAchievement = [1, 5, 10, 50, 100].some(t => (user.stats && user.stats.territoriesCaptured >= t) && !(user.achievements || []).includes('territories_' + t))
      ? ACHIEVEMENT_DEFS['territories_' + [1, 5, 10, 50, 100].find(t => (user.stats && user.stats.territoriesCaptured >= t) && !(user.achievements || []).includes('territories_' + t))] : null;
    const toReturn = newAchievement || territoryAchievement;

    res.json({
      success: true,
      message: 'Country claimed successfully',
      country: countryName,
      province: province.name,
      provinceId: province.id,
      ...(toReturn && { newAchievement: toReturn, achievements: user.achievements })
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

// Unclaimed territory: no user and no alliance owner
const unclaimedWhere = { ownerId: null, allianceOwnerId: null };
function isClaimedByOther(existing, userId, allianceId) {
  if (!existing) return false;
  if (existing.ownerId != null && existing.ownerId !== userId) return true;
  if (existing.allianceOwnerId != null && existing.allianceOwnerId !== allianceId) return true;
  return false;
}

// POST /claim-province (claim additional province for a fee); optional forAlliance = true (higher cost, alliance name on map)
router.post('/claim-province', authenticateToken, async (req, res) => {
  try {
    const { countryName: rawCountry, provinceName, adm1Code, forAlliance } = req.body;
    const countryName = normalizeCountryName(rawCountry || '');
    const claimForAlliance = forAlliance === true;
    const FEE = 500;
    const FEE_ALLIANCE = 1500;
    const fee = claimForAlliance ? FEE_ALLIANCE : FEE;
    if (!countryName) {
      return res.status(400).json({ success: false, message: 'Country name required' });
    }
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (claimForAlliance && !user.allianceId) {
      return res.status(400).json({ success: false, message: 'You must be in an alliance to claim for the alliance' });
    }
    var playerRes = getPlayerResources(user);
    if (playerRes.credits < fee) {
      return res.status(400).json({
        success: false,
        message: 'Not enough credits to claim a province',
        required: fee,
        current: playerRes.credits
      });
    }

    let province;
    if (adm1Code) {
      province = await Territory.findOne({ where: { ...unclaimedWhere, adm1Code } });
      if (!province) {
        const existing = await Territory.findOne({ where: { adm1Code } });
        if (isClaimedByOther(existing, user.id, user.allianceId)) {
          return res.status(400).json({ success: false, message: 'Already claimed by another player or alliance' });
        }
      }
    }
    if (!province && provinceName) {
      const provName = String(provinceName).trim();
      province = await Territory.findOne({
        where: {
          ...unclaimedWhere,
          countryName,
          [Op.or]: [{ name: `${countryName} - ${provName}` }, { name: provName }]
        }
      });
      if (!province && adm1Code) {
        const existing = await Territory.findOne({ where: { adm1Code } });
        if (isClaimedByOther(existing, user.id, user.allianceId)) {
          return res.status(400).json({ success: false, message: 'Already claimed by another player or alliance' });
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
          connections: [], events: [], stats: { battlesWon: 0, battlesLost: 0, totalTrade: 0, electionsHeld: 0, disasters: 0 },
          lastUpdate: new Date(),
          ownerId: null,
          allianceOwnerId: null
        });
      }
    } else if (!province) {
      province = await Territory.findOne({ where: { ...unclaimedWhere, countryName } });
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
          connections: [], events: [], stats: { battlesWon: 0, battlesLost: 0, totalTrade: 0, electionsHeld: 0, disasters: 0 },
          lastUpdate: new Date(),
          ownerId: null,
          allianceOwnerId: null
        });
      }
    }

    deductResources(user, { credits: fee });
    if (claimForAlliance) {
      province.allianceOwnerId = user.allianceId;
      province.ownerId = null;
    } else {
      province.ownerId = user.id;
      province.allianceOwnerId = null;
    }
    await province.save();
    const newAchievement = tryUnlockAchievement(user, 'first_territory');
    addStat(user, 'territoriesCaptured', 1);
    tryUnlockTerritoryAchievements(user);
    await user.save();

    res.json({
      success: true,
      message: claimForAlliance ? 'Province claimed for your alliance' : 'Province claimed successfully',
      country: countryName,
      province: province.name,
      provinceId: province.id,
      forAlliance: claimForAlliance,
      creditsLeft: getPlayerResources(user).credits,
      resources: getPlayerResources(user),
      ...(newAchievement && { newAchievement, achievements: user.achievements })
    });
  } catch (error) {
    console.error('Claim province error:', error);
    res.status(500).json({ success: false, message: 'Server error while claiming province', error: error.message });
  }
});

// GET /my-provinces - get provinces owned by the user or by the user's alliance
router.get('/my-provinces', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId, { attributes: ['id', 'allianceId'] });
    if (!user) return res.status(404).json({ message: 'User not found' });
    const where = user.allianceId
      ? { [Op.or]: [{ ownerId: user.id }, { allianceOwnerId: user.allianceId }] }
      : { ownerId: user.id };
    const territories = await Territory.findAll({ where });
    const provinces = territories.map(t => ({
      ...t.toJSON(),
      isAllianceOwned: !!t.allianceOwnerId
    }));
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

// GET /provinces-map - all territories for map (id, countryName, name, ownerId, allianceOwnerId, displayName, color)
router.get('/provinces-map', async (req, res) => {
  const start = Date.now();
  console.log('[provinces-map] Loading...');
  try {
    const territories = await Territory.findAll({
      attributes: ['id', 'countryName', 'name', 'ownerId', 'allianceOwnerId', 'adm1Code'],
      raw: true
    });
    const ownerIds = [...new Set(territories.map(t => t.ownerId).filter(Boolean))];
    const allianceIds = [...new Set(territories.map(t => t.allianceOwnerId).filter(Boolean))];
    const users = ownerIds.length ? await User.findAll({ where: { id: ownerIds }, attributes: ['id', 'username', 'countryName', 'countryColor'], raw: true }) : [];
    const alliances = allianceIds.length ? await Alliance.findAll({ where: { id: allianceIds }, attributes: ['id', 'name', 'color'], raw: true }) : [];
    const userMap = Object.fromEntries(users.map(u => [u.id, u]));
    const allianceMap = Object.fromEntries(alliances.map(a => [a.id, a]));

    const byKey = {};
    for (const t of territories) {
      const c = normalizeCountryName(t.countryName);
      const provPart = t.name.startsWith(`${t.countryName} - `) ? t.name.slice(t.countryName.length + 3) : t.name;
      let displayName = null;
      let color = '#444';
      if (t.ownerId) {
        const u = userMap[t.ownerId];
        displayName = (u && (u.countryName || u.username)) ? (u.countryName || u.username) : 'Player';
        color = (u && u.countryColor) ? u.countryColor : '#00d4ff';
      } else if (t.allianceOwnerId) {
        const a = allianceMap[t.allianceOwnerId];
        displayName = (a && a.name) ? a.name : 'Alliance';
        color = (a && a.color) ? a.color : '#888';
      }
      const rec = { id: t.id, countryName: c, name: t.name, ownerId: t.ownerId, allianceOwnerId: t.allianceOwnerId || null, displayName, color };
      if (t.adm1Code) byKey[t.adm1Code] = rec;
      const nameKey = `${c}|${provPart}`;
      byKey[nameKey] = rec;
      if (t.countryName !== c) byKey[`${t.countryName}|${provPart}`] = rec;
    }
    const keys = Object.keys(byKey).length;
    console.log(`[provinces-map] Done: ${territories.length} territories, ${keys} lookup keys (${Date.now() - start}ms)`);
    res.json({ provinces: territories, byKey });
  } catch (error) {
    console.error('[provinces-map] Error:', error.message);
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

// POST /territory/:id/set-mandate - designate territory as alliance mandate (owner only, must be in alliance)
router.post('/territory/:id/set-mandate', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const territory = await Territory.findByPk(req.params.id);
    if (!territory) return res.status(404).json({ message: 'Territory not found' });
    if (territory.ownerId !== user.id) return res.status(403).json({ message: 'You do not own this territory' });
    const setMandate = req.body.set === true;
    if (setMandate) {
      if (!user.allianceId) return res.status(400).json({ message: 'You must be in an alliance to set a mandate' });
      territory.mandateAllianceId = user.allianceId;
    } else {
      territory.mandateAllianceId = null;
    }
    await territory.save();
    res.json({ message: setMandate ? 'Territory set as alliance mandate' : 'Mandate removed', territory: territory.toJSON() });
  } catch (error) {
    console.error('Set mandate error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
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

// Mandate: share of territory output distributed to each alliance member (split equally; total shared = this fraction)
const MANDATE_SHARE = 0.15;

// POST /gather-resources
router.post('/gather-resources', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    await runTerritoryUpkeep(user);
    await user.save();
    await resolveExpiredProvinceBattles();

    const territories = await Territory.findAll({ where: { ownerId: user.id } });
    if (territories.length === 0) {
      return res.status(400).json({ message: 'You do not own any territories' });
    }
    
    const gathered = { credits: 0, lumber: 0, supplies: 0, food: 0, technology: 0 };
    const resourceKeys = ['credits', 'lumber', 'supplies', 'food', 'technology'];
    
    for (const territory of territories) {
      const tr = territory.resources || {};
      const fromTerritory = {};
      resourceKeys.forEach(key => {
        fromTerritory[key] = Math.floor(tr[key] || 0);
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

      if (territory.mandateAllianceId && fromTerritory.credits + fromTerritory.lumber + fromTerritory.supplies + fromTerritory.food + fromTerritory.technology > 0) {
        const alliance = await Alliance.findByPk(territory.mandateAllianceId);
        const memberIds = (alliance && (alliance.memberList || []).map(m => m.user)) || [];
        if (memberIds.length > 0) {
          const perMember = {};
          resourceKeys.forEach(key => {
            const total = fromTerritory[key] || 0;
            const mandateAmount = Math.floor(total * MANDATE_SHARE);
            gathered[key] += (total - mandateAmount);
            perMember[key] = Math.floor(mandateAmount / memberIds.length);
          });
          for (const memberId of memberIds) {
            const member = await User.findByPk(memberId);
            if (!member) continue;
            const r = getPlayerResources(member);
            const next = {
              credits: r.credits + (perMember.credits || 0),
              lumber: r.lumber + (perMember.lumber || 0),
              supplies: r.supplies + (perMember.supplies || 0),
              food: r.food + (perMember.food || 0),
              technology: r.technology + (perMember.technology || 0)
            };
            setPlayerResources(member, next);
            await member.save();
          }
          continue;
        }
      }
      resourceKeys.forEach(key => { gathered[key] += fromTerritory[key] || 0; });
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
        newAchievementCore = tryUnlockCoreLevelAchievement(user, nc.level);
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
    res.status(500).json({ success: false, message: 'Server error', error: error.message     });
  }
});

// --- Direct messages (in-memory; resets on server restart) ---
let dmMessages = [];

// --- Alliances (rudimentary) ---
const TREASURY_KEYS = ['credits', 'lumber', 'supplies', 'food', 'technology', 'essence'];

function normalizeTreasury(treasury) {
  const t = treasury && typeof treasury === 'object' ? treasury : {};
  const out = {};
  TREASURY_KEYS.forEach(k => { out[k] = typeof t[k] === 'number' ? t[k] : 0; });
  return out;
}

// GET /alliances - list alliances (for browsing/joining)
router.get('/alliances', authenticateToken, async (req, res) => {
  try {
    const list = await Alliance.findAll({
      where: { status: 'active' },
      attributes: ['id', 'name', 'tag', 'description', 'flagUrl', 'leaderId', 'memberList', 'stats', 'level'],
      order: [['name', 'ASC']]
    });
    const baseUrl = req.protocol + '://' + (req.get('host') || 'localhost');
    const payload = list.map(a => ({
      id: a.id,
      name: a.name,
      tag: a.tag,
      description: (a.description || '').slice(0, 200),
      flagUrl: a.flagUrl ? (a.flagUrl.startsWith('http') ? a.flagUrl : baseUrl + (a.flagUrl.startsWith('/') ? '' : '/') + a.flagUrl) : null,
      memberCount: (a.memberList && a.memberList.length) || 0,
      territoryCount: (a.stats && typeof a.stats.totalTerritories === 'number') ? a.stats.totalTerritories : 0,
      level: a.level || 1
    }));
    res.json({ alliances: payload });
  } catch (error) {
    console.error('List alliances error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /alliance/me - current user's alliance (if any)
router.get('/alliance/me', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId, { attributes: ['id', 'username', 'allianceId'] });
    if (!user || !user.allianceId) {
      return res.json({ alliance: null });
    }
    const alliance = await Alliance.findByPk(user.allianceId);
    if (!alliance || alliance.status !== 'active') {
      user.allianceId = null;
      await user.save();
      return res.json({ alliance: null });
    }
    const memberIds = (alliance.memberList || []).map(m => m.user);
    const territoryCount = await Territory.count({ where: { ownerId: { [Op.in]: memberIds } } });
    const memberCount = (alliance.memberList || []).length;
    const myMember = (alliance.memberList || []).find(m => m.user === user.id);
    const myDonated = normalizeTreasury(myMember && myMember.donated ? myMember.donated : {});
    const baseUrl = req.protocol + '://' + (req.get('host') || 'localhost');
    const flagUrl = alliance.flagUrl ? (alliance.flagUrl.startsWith('http') ? alliance.flagUrl : baseUrl + (alliance.flagUrl.startsWith('/') ? '' : '/') + alliance.flagUrl) : null;
    res.json({
      alliance: {
        id: alliance.id,
        name: alliance.name,
        tag: alliance.tag,
        description: alliance.description || '',
        flagUrl: flagUrl || null,
        leaderId: alliance.leaderId,
        memberCount,
        territoryCount,
        level: alliance.level || 1,
        treasury: normalizeTreasury(alliance.treasury),
        myDonated
      }
    });
  } catch (error) {
    console.error('Alliance me error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

const ALLIANCE_DESCRIPTION_MAX = 1024;
const ALLIANCE_FLAG_MAX_BYTES = 300 * 1024;

// POST /alliance/create - create alliance
router.post('/alliance/create', authenticateToken, async (req, res) => {
  try {
    const { name, tag, description } = req.body;
    if (!name || !tag || name.length < 3 || name.length > 30 || tag.length < 2 || tag.length > 5) {
      return res.status(400).json({ message: 'Name (3–30 chars) and tag (2–5 chars) required' });
    }
    if (description != null && String(description).length > ALLIANCE_DESCRIPTION_MAX) {
      return res.status(400).json({ message: 'Description must be ' + ALLIANCE_DESCRIPTION_MAX + ' characters or fewer' });
    }
    if (!isAllianceNameAllowed(name, tag)) {
      return res.status(400).json({ message: 'Alliance name or tag is not allowed' });
    }
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.allianceId) {
      return res.status(400).json({ message: 'Leave your current alliance first' });
    }
    const existingName = await Alliance.findOne({ where: { name: name.trim() } });
    if (existingName) return res.status(400).json({ message: 'Alliance name already taken' });
    const existingTag = await Alliance.findOne({ where: { tag: tag.trim().toUpperCase() } });
    if (existingTag) return res.status(400).json({ message: 'Alliance tag already taken' });

    const treasury = normalizeTreasury({});
    const desc = description != null ? String(description).trim().slice(0, ALLIANCE_DESCRIPTION_MAX) : null;
    const alliance = await Alliance.create({
      name: name.trim(),
      tag: tag.trim().toUpperCase(),
      description: desc || null,
      leaderId: user.id,
      memberList: [{ user: user.id, joinedAt: new Date(), contribution: 0, rank: 'leader', donated: {} }],
      treasury,
      territories: [],
      stats: { totalMembers: 1, totalPower: 0, totalTerritories: 0, battlesWon: 0, battlesLost: 0, totalWealth: 0 }
    });
    user.allianceId = alliance.id;
    const newAchievementAlliance = tryUnlockAchievement(user, 'alliance_joined');
    await user.save();

    res.json({
      success: true,
      message: 'Alliance created',
      ...(newAchievementAlliance && { newAchievement: newAchievementAlliance, achievements: user.achievements }),
      alliance: {
        id: alliance.id,
        name: alliance.name,
        tag: alliance.tag,
        description: alliance.description || '',
        flagUrl: alliance.flagUrl || null,
        memberCount: 1,
        territoryCount: 0,
        treasury: normalizeTreasury(alliance.treasury)
      }
    });
  } catch (error) {
    console.error('Create alliance error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /alliance/update - update description and/or flag (leader only)
router.put('/alliance/update', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!user.allianceId) return res.status(400).json({ message: 'Not in an alliance' });

    const alliance = await Alliance.findByPk(user.allianceId);
    if (!alliance || alliance.status !== 'active') return res.status(404).json({ message: 'Alliance not found' });
    if (alliance.leaderId !== user.id) return res.status(403).json({ message: 'Only the alliance leader can update this' });

    const { description, flag, color } = req.body || {};
    if (description !== undefined) {
      const d = String(description).trim().slice(0, ALLIANCE_DESCRIPTION_MAX);
      alliance.description = d || null;
    }
    if (color !== undefined) {
      const c = String(color).trim();
      alliance.color = /^#[0-9A-Fa-f]{3,6}$/.test(c) ? c : (c === '' ? null : alliance.color);
    }
    if (flag !== undefined && flag !== null && flag !== '') {
      const buf = Buffer.from(flag, 'base64');
      if (buf.length > ALLIANCE_FLAG_MAX_BYTES) {
        return res.status(400).json({ message: 'Flag image too large (max 300KB)' });
      }
      const uploadsDir = path.join(__dirname, '..', 'public', 'uploads', 'flags');
      try {
        if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
      } catch (e) {
        console.error('mkdir flags:', e);
        return res.status(500).json({ message: 'Failed to save flag' });
      }
      const ext = buf[0] === 0x89 && buf[1] === 0x50 ? 'png' : (buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : 'png');
      const filename = 'alliance-' + alliance.id + '.' + ext;
      const filepath = path.join(uploadsDir, filename);
      fs.writeFileSync(filepath, buf);
      alliance.flagUrl = '/uploads/flags/' + filename;
    }
    await alliance.save();

    const baseUrl = req.protocol + '://' + (req.get('host') || 'localhost');
    const flagUrl = alliance.flagUrl ? (alliance.flagUrl.startsWith('http') ? alliance.flagUrl : baseUrl + (alliance.flagUrl.startsWith('/') ? '' : '/') + alliance.flagUrl) : null;
    res.json({
      success: true,
      message: 'Alliance updated',
      alliance: {
        id: alliance.id,
        description: alliance.description || '',
        flagUrl: flagUrl || null,
        color: alliance.color || null
      }
    });
  } catch (error) {
    console.error('Alliance update error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /alliance/join - join by alliance id
router.post('/alliance/join', authenticateToken, async (req, res) => {
  try {
    const { allianceId } = req.body;
    if (!allianceId) return res.status(400).json({ message: 'allianceId required' });
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.allianceId) return res.status(400).json({ message: 'You are already in an alliance' });

    const alliance = await Alliance.findByPk(allianceId);
    if (!alliance || alliance.status !== 'active') return res.status(404).json({ message: 'Alliance not found' });
    const list = alliance.memberList || [];
    if (list.some(m => m.user === user.id)) {
      user.allianceId = alliance.id;
      await user.save();
      return res.json({ success: true, message: 'Joined alliance', allianceId: alliance.id });
    }
    list.push({ user: user.id, joinedAt: new Date(), contribution: 0, rank: 'recruit', donated: {} });
    alliance.memberList = list;
    alliance.stats = alliance.stats || {};
    alliance.stats.totalMembers = list.length;
    await alliance.save();
    user.allianceId = alliance.id;
    const newAchievementAlliance = tryUnlockAchievement(user, 'alliance_joined');
    await user.save();

    res.json({
      success: true,
      message: 'Joined alliance',
      allianceId: alliance.id,
      ...(newAchievementAlliance && { newAchievement: newAchievementAlliance, achievements: user.achievements })
    });
  } catch (error) {
    console.error('Join alliance error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /alliance/leave
router.post('/alliance/leave', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!user.allianceId) return res.status(400).json({ message: 'You are not in an alliance' });

    const alliance = await Alliance.findByPk(user.allianceId);
    if (alliance) {
      const list = (alliance.memberList || []).filter(m => m.user !== user.id);
      alliance.memberList = list;
      alliance.stats = alliance.stats || {};
      alliance.stats.totalMembers = list.length;
      if (alliance.leaderId === user.id && list.length > 0) {
        alliance.leaderId = list[0].user;
        const leaderEntry = list.find(m => m.user === alliance.leaderId);
        if (leaderEntry) leaderEntry.rank = 'leader';
      } else if (list.length === 0) {
        await alliance.destroy();
      } else {
        await alliance.save();
      }
    }
    user.allianceId = null;
    await user.save();

    res.json({ success: true, message: 'Left alliance' });
  } catch (error) {
    console.error('Leave alliance error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /alliance/treasury/donate
router.post('/alliance/treasury/donate', authenticateToken, async (req, res) => {
  try {
    const amounts = req.body || {};
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!user.allianceId) return res.status(400).json({ message: 'Not in an alliance' });

    const alliance = await Alliance.findByPk(user.allianceId);
    if (!alliance || alliance.status !== 'active') return res.status(404).json({ message: 'Alliance not found' });

    const playerRes = getPlayerResources(user);
    const toDonate = {};
    let hasAny = false;
    TREASURY_KEYS.forEach(k => {
      const amt = typeof amounts[k] === 'number' ? Math.floor(amounts[k]) : 0;
      if (amt > 0) {
        const have = playerRes[k] != null ? playerRes[k] : 0;
        const give = Math.min(amt, have);
        if (give > 0) {
          toDonate[k] = give;
          hasAny = true;
        }
      }
    });
    if (!hasAny) return res.status(400).json({ message: 'Specify at least one resource amount to donate' });

    deductResources(user, toDonate);
    const treasury = normalizeTreasury(alliance.treasury);
    TREASURY_KEYS.forEach(k => { if (toDonate[k]) treasury[k] += toDonate[k]; });
    alliance.treasury = treasury;
    const memberList = alliance.memberList || [];
    const memberEntry = memberList.find(m => m.user === user.id);
    if (memberEntry) {
      memberEntry.donated = memberEntry.donated || {};
      TREASURY_KEYS.forEach(k => { if (toDonate[k]) memberEntry.donated[k] = (memberEntry.donated[k] || 0) + toDonate[k]; });
      alliance.memberList = memberList;
    }
    await user.save();
    await alliance.save();

    const myDonated = memberEntry && memberEntry.donated ? normalizeTreasury(memberEntry.donated) : normalizeTreasury({});
    res.json({
      success: true,
      message: 'Donated to alliance treasury',
      resources: getPlayerResources(user),
      treasury: normalizeTreasury(alliance.treasury),
      myDonated
    });
  } catch (error) {
    console.error('Treasury donate error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /alliance/treasury/withdraw
router.post('/alliance/treasury/withdraw', authenticateToken, async (req, res) => {
  try {
    const amounts = req.body || {};
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (!user.allianceId) return res.status(400).json({ message: 'Not in an alliance' });

    const alliance = await Alliance.findByPk(user.allianceId);
    if (!alliance || alliance.status !== 'active') return res.status(404).json({ message: 'Alliance not found' });

    const treasury = normalizeTreasury(alliance.treasury);
    const toWithdraw = {};
    let hasAny = false;
    TREASURY_KEYS.forEach(k => {
      const amt = typeof amounts[k] === 'number' ? Math.floor(amounts[k]) : 0;
      if (amt > 0 && (treasury[k] || 0) >= amt) {
        toWithdraw[k] = amt;
        hasAny = true;
      }
    });
    if (!hasAny) return res.status(400).json({ message: 'Specify at least one resource amount to withdraw (within treasury balance)' });

    TREASURY_KEYS.forEach(k => { if (toWithdraw[k]) treasury[k] -= toWithdraw[k]; });
    alliance.treasury = treasury;
    const playerRes = getPlayerResources(user);
    TREASURY_KEYS.forEach(k => {
      if (toWithdraw[k]) playerRes[k] = (playerRes[k] || 0) + toWithdraw[k];
    });
    setPlayerResources(user, playerRes);
    await alliance.save();
    await user.save();

    res.json({
      success: true,
      message: 'Withdrawn from alliance treasury',
      resources: getPlayerResources(user),
      treasury: normalizeTreasury(alliance.treasury)
    });
  } catch (error) {
    console.error('Treasury withdraw error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /users/by-username/:username - look up user by username (for opening DM)
router.get('/users/by-username/:username', authenticateToken, async (req, res) => {
  try {
    const u = await User.findOne({
      where: { username: req.params.username.trim() },
      attributes: ['id', 'username']
    });
    if (!u) return res.status(404).json({ message: 'User does not exist' });
    res.json({ user: { id: u.id, username: u.username } });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /chat/dm-partners - users the current user has DMed with
router.get('/chat/dm-partners', authenticateToken, async (req, res) => {
  try {
    const userId = req.userId;
    const partnerIds = new Set();
    dmMessages.forEach(m => {
      if (m.fromUserId === userId) partnerIds.add(m.toUserId);
      if (m.toUserId === userId) partnerIds.add(m.fromUserId);
    });
    if (partnerIds.size === 0) return res.json({ partners: [] });
    const users = await User.findAll({
      where: { id: { [Op.in]: Array.from(partnerIds) } },
      attributes: ['id', 'username']
    });
    res.json({ partners: users.map(u => ({ id: u.id, username: u.username })) });
  } catch (error) {
    console.error('DM partners error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /chat/dm/:userId - conversation with that user
router.get('/chat/dm/:userId', authenticateToken, async (req, res) => {
  try {
    const me = req.userId;
    const other = parseInt(req.params.userId, 10);
    if (isNaN(other)) return res.status(400).json({ message: 'Invalid user id' });
    const messages = dmMessages.filter(m =>
      (m.fromUserId === me && m.toUserId === other) || (m.fromUserId === other && m.toUserId === me)
    );
    messages.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    res.json({ messages });
  } catch (error) {
    console.error('DM conversation error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /chat/dm - send a DM (body: toUsername, text)
router.post('/chat/dm', authenticateToken, async (req, res) => {
  try {
    const { toUsername, text } = req.body || {};
    if (!toUsername || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ message: 'toUsername and text required' });
    }
    const fromUser = await User.findByPk(req.userId, { attributes: ['id', 'username'] });
    if (!fromUser) return res.status(404).json({ message: 'User not found' });
    const toUser = await User.findOne({ where: { username: String(toUsername).trim() }, attributes: ['id', 'username'] });
    if (!toUser) return res.status(400).json({ message: 'User does not exist' });
    if (toUser.id === fromUser.id) return res.status(400).json({ message: 'Cannot message yourself' });

    const msg = {
      fromUserId: fromUser.id,
      toUserId: toUser.id,
      fromUsername: fromUser.username,
      toUsername: toUser.username,
      text: text.trim().slice(0, 1000),
      timestamp: new Date()
    };
    dmMessages.push(msg);
    if (dmMessages.length > 10000) dmMessages = dmMessages.slice(-5000);

    res.json({ success: true, message: msg });
  } catch (error) {
    console.error('DM send error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// --- War: declare, battles, weapons ---
router.post('/war/declare', authenticateToken, async (req, res) => {
  try {
    await resolveExpiredProvinceBattles();
    const { targetUsername, targetUserId } = req.body || {};
    let defenderId = targetUserId != null ? parseInt(targetUserId, 10) : NaN;
    if (Number.isNaN(defenderId) && targetUsername) {
      const u = await User.findOne({ where: { username: String(targetUsername).trim() }, attributes: ['id', 'allianceId'] });
      defenderId = u ? u.id : NaN;
    }
    if (Number.isNaN(defenderId)) {
      return res.status(400).json({ message: 'targetUsername or targetUserId required' });
    }
    if (defenderId === req.userId) {
      return res.status(400).json({ message: 'Cannot declare war on yourself' });
    }
    const me = await User.findByPk(req.userId, { attributes: ['id', 'allianceId'] });
    const defender = await User.findByPk(defenderId, { attributes: ['id', 'allianceId'] });
    if (!defender) return res.status(404).json({ message: 'Target player not found' });
    if (me && defender && me.allianceId && defender.allianceId && me.allianceId === defender.allianceId) {
      return res.status(400).json({ message: 'Cannot declare war on a member of your own alliance' });
    }
    const existing = await findActivePlayerWarBetween(req.userId, defenderId);
    if (existing) {
      return res.json({
        success: true,
        message: 'Already at war with this player',
        war: {
          id: existing.id,
          warType: 'player',
          attackerId: existing.attackerId,
          defenderId: existing.defenderId,
          attackerPeaceAccepted: existing.attackerPeaceAccepted,
          defenderPeaceAccepted: existing.defenderPeaceAccepted
        }
      });
    }
    const war = await War.create({
      warType: 'player',
      attackerId: req.userId,
      defenderId,
      attackerAllianceId: null,
      defenderAllianceId: null,
      attackerPeaceAccepted: false,
      defenderPeaceAccepted: false,
      status: 'active',
      declaredAt: new Date()
    });
    res.json({
      success: true,
      message: 'War declared',
      war: {
        id: war.id,
        warType: 'player',
        attackerId: war.attackerId,
        defenderId: war.defenderId,
        attackerPeaceAccepted: false,
        defenderPeaceAccepted: false
      }
    });
  } catch (error) {
    console.error('War declare error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /war/alliance/declare — alliance leaders only; full alliance vs alliance
router.post('/war/alliance/declare', authenticateToken, async (req, res) => {
  try {
    await resolveExpiredProvinceBattles();
    const targetAllianceId = parseInt((req.body || {}).targetAllianceId, 10);
    if (Number.isNaN(targetAllianceId)) {
      return res.status(400).json({ message: 'targetAllianceId required' });
    }
    const user = await User.findByPk(req.userId, { attributes: ['id', 'allianceId'] });
    if (!user || !user.allianceId) {
      return res.status(400).json({ message: 'You must be in an alliance' });
    }
    if (user.allianceId === targetAllianceId) {
      return res.status(400).json({ message: 'Cannot declare war on your own alliance' });
    }
    const myAlliance = await Alliance.findByPk(user.allianceId);
    const targetAlliance = await Alliance.findByPk(targetAllianceId);
    if (!myAlliance || myAlliance.status !== 'active') {
      return res.status(400).json({ message: 'Your alliance is not active' });
    }
    if (!targetAlliance || targetAlliance.status !== 'active') {
      return res.status(404).json({ message: 'Target alliance not found' });
    }
    if (myAlliance.leaderId !== user.id) {
      return res.status(403).json({ message: 'Only the alliance leader can declare alliance war' });
    }
    const existing = await findActiveAllianceWarBetween(user.allianceId, targetAllianceId);
    if (existing) {
      return res.json({
        success: true,
        message: 'Already at war with this alliance',
        war: {
          id: existing.id,
          warType: 'alliance',
          attackerAllianceId: existing.attackerAllianceId,
          defenderAllianceId: existing.defenderAllianceId,
          attackerPeaceAccepted: existing.attackerPeaceAccepted,
          defenderPeaceAccepted: existing.defenderPeaceAccepted
        }
      });
    }
    const war = await War.create({
      warType: 'alliance',
      attackerId: null,
      defenderId: null,
      attackerAllianceId: user.allianceId,
      defenderAllianceId: targetAllianceId,
      attackerPeaceAccepted: false,
      defenderPeaceAccepted: false,
      status: 'active',
      declaredAt: new Date()
    });
    res.json({
      success: true,
      message: 'Alliance war declared — members of both alliances may siege each other\'s territories',
      war: {
        id: war.id,
        warType: 'alliance',
        attackerAllianceId: war.attackerAllianceId,
        defenderAllianceId: war.defenderAllianceId,
        attackerPeaceAccepted: false,
        defenderPeaceAccepted: false
      }
    });
  } catch (error) {
    console.error('Alliance war declare error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /war/peace/accept — alliance wars only; both alliance leaders must accept
router.post('/war/peace/accept', authenticateToken, async (req, res) => {
  try {
    await resolveExpiredProvinceBattles();
    const warId = parseInt((req.body || {}).warId, 10);
    if (Number.isNaN(warId)) {
      return res.status(400).json({ message: 'warId required' });
    }
    const war = await War.findByPk(warId);
    if (!war || war.status !== 'active') {
      return res.status(400).json({ message: 'War not found or already ended' });
    }

    if (war.warType !== 'alliance') {
      return res.status(400).json({ message: 'Peace treaties apply only between alliances; end player wars simply by mutual agreement offline' });
    }

    const me = await User.findByPk(req.userId, { attributes: ['id', 'allianceId'] });
    if (!me || !me.allianceId) {
      return res.status(403).json({ message: 'You are not in an alliance' });
    }
    const myAl = await Alliance.findByPk(me.allianceId);
    if (!myAl || myAl.leaderId !== req.userId) {
      return res.status(403).json({ message: 'Only your alliance leader can sign a peace treaty' });
    }
    if (war.attackerAllianceId === me.allianceId) {
      war.attackerPeaceAccepted = true;
    } else if (war.defenderAllianceId === me.allianceId) {
      war.defenderPeaceAccepted = true;
    } else {
      return res.status(403).json({ message: 'Your alliance is not a party to this war' });
    }

    await war.save();

    let peaceComplete = false;
    if (war.attackerPeaceAccepted && war.defenderPeaceAccepted) {
      await finishWarWithPeaceTreaty(war);
      peaceComplete = true;
    }

    const fresh = await War.findByPk(warId);
    res.json({
      success: true,
      peaceComplete,
      message: peaceComplete ? 'Peace treaty signed — war ended' : 'Your side has accepted peace; waiting for the other party',
      war: fresh
        ? {
            id: fresh.id,
            warType: fresh.warType,
            status: fresh.status,
            attackerId: fresh.attackerId,
            defenderId: fresh.defenderId,
            attackerAllianceId: fresh.attackerAllianceId,
            defenderAllianceId: fresh.defenderAllianceId,
            attackerPeaceAccepted: fresh.attackerPeaceAccepted,
            defenderPeaceAccepted: fresh.defenderPeaceAccepted
          }
        : null
    });
  } catch (error) {
    console.error('Peace accept error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/war/status', authenticateToken, async (req, res) => {
  try {
    await resolveExpiredProvinceBattles();
    const me = await User.findByPk(req.userId, { attributes: ['id', 'allianceId'] });

    const playerWars = await War.findAll({
      where: {
        warType: 'player',
        status: 'active',
        [Op.or]: [{ attackerId: req.userId }, { defenderId: req.userId }]
      }
    });
    const oppIds = new Set();
    playerWars.forEach((w) => {
      oppIds.add(w.attackerId === req.userId ? w.defenderId : w.attackerId);
    });
    const oppUsers = oppIds.size
      ? await User.findAll({ where: { id: [...oppIds] }, attributes: ['id', 'username'] })
      : [];
    const userMap = Object.fromEntries(oppUsers.map((u) => [u.id, u.username]));

    let allianceWars = [];
    if (me && me.allianceId) {
      const aw = await War.findAll({
        where: {
          warType: 'alliance',
          status: 'active',
          [Op.or]: [{ attackerAllianceId: me.allianceId }, { defenderAllianceId: me.allianceId }]
        }
      });
      const alIds = new Set();
      aw.forEach((w) => {
        alIds.add(w.attackerAllianceId === me.allianceId ? w.defenderAllianceId : w.attackerAllianceId);
      });
      const als = alIds.size
        ? await Alliance.findAll({ where: { id: [...alIds] }, attributes: ['id', 'name', 'tag'] })
        : [];
      const alMap = Object.fromEntries(als.map((a) => [a.id, a]));
      allianceWars = aw.map((w) => {
        const enemyAlId = w.attackerAllianceId === me.allianceId ? w.defenderAllianceId : w.attackerAllianceId;
        const enemy = alMap[enemyAlId];
        const mySideAttacker = w.attackerAllianceId === me.allianceId;
        return {
          id: w.id,
          warType: 'alliance',
          attackerAllianceId: w.attackerAllianceId,
          defenderAllianceId: w.defenderAllianceId,
          myAllianceIsAttacker: mySideAttacker,
          enemyAllianceId: enemyAlId,
          enemyAllianceName: enemy ? enemy.name : '?',
          enemyAllianceTag: enemy ? enemy.tag : '',
          attackerPeaceAccepted: w.attackerPeaceAccepted,
          defenderPeaceAccepted: w.defenderPeaceAccepted,
          declaredAt: w.declaredAt
        };
      });
    }

    res.json({
      wars: playerWars.map((w) => ({
        id: w.id,
        warType: 'player',
        attackerId: w.attackerId,
        defenderId: w.defenderId,
        opponentId: w.attackerId === req.userId ? w.defenderId : w.attackerId,
        opponentUsername: userMap[w.attackerId === req.userId ? w.defenderId : w.attackerId] || '?',
        iAmAttacker: w.attackerId === req.userId,
        declaredAt: w.declaredAt
      })),
      allianceWars
    });
  } catch (error) {
    console.error('War status error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/war/territory-context/:territoryId', authenticateToken, async (req, res) => {
  try {
    await resolveExpiredProvinceBattles();
    const tid = parseInt(req.params.territoryId, 10);
    if (Number.isNaN(tid)) return res.status(400).json({ message: 'Invalid territory' });
    const territory = await Territory.findByPk(tid);
    if (!territory) return res.status(404).json({ message: 'Territory not found' });
    const defenderIds = await getDefenderUserIds(territory);
    const war = await userAtWarOnTerritory(req.userId, territory);
    const role = await getUserBattleRole(req.userId, territory);
    const battle = await ProvinceBattle.findOne({
      where: { territoryId: tid, status: 'active' }
    });

    const userRow = await User.findByPk(req.userId);
    if (userRow) tickUserDissent(userRow);

    let siegeReach = null;
    if (war && role === 'attacker' && !battle && userRow) {
      siegeReach = await evaluateSiegeLaunch(userRow, territory);
    }
    if (userRow) await userRow.save();

    res.json({
      territoryId: tid,
      defenderIds,
      atWar: !!war,
      role,
      dissent: userRow ? (typeof userRow.dissent === 'number' ? userRow.dissent : 0) : 0,
      dissentMax: DISSENT_MAX,
      dissentPerHour: DISSENT_PER_HOUR,
      dissentRemoteSiegeMin: DISSENT_REMOTE_SIEGE_MIN,
      siegeReach,
      battle: battle
        ? {
            id: battle.id,
            initiatorId: battle.initiatorId,
            attackerDamage: battle.attackerDamage,
            defenderDamage: battle.defenderDamage,
            startedAt: battle.startedAt,
            endsAt: battle.endsAt
          }
        : null
    });
  } catch (error) {
    console.error('War territory context error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/war/battle/territory/:territoryId', authenticateToken, async (req, res) => {
  try {
    await resolveExpiredProvinceBattles();
    const tid = parseInt(req.params.territoryId, 10);
    if (Number.isNaN(tid)) return res.status(400).json({ message: 'Invalid territory' });
    const battle = await ProvinceBattle.findOne({
      where: { territoryId: tid, status: 'active' }
    });
    if (!battle) return res.json({ battle: null });
    res.json({
      battle: {
        id: battle.id,
        territoryId: battle.territoryId,
        initiatorId: battle.initiatorId,
        attackerDamage: battle.attackerDamage,
        defenderDamage: battle.defenderDamage,
        startedAt: battle.startedAt,
        endsAt: battle.endsAt
      }
    });
  } catch (error) {
    console.error('Battle territory error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/war/battle/start', authenticateToken, async (req, res) => {
  try {
    await resolveExpiredProvinceBattles();
    const territoryId = parseInt((req.body || {}).territoryId, 10);
    if (Number.isNaN(territoryId)) {
      return res.status(400).json({ message: 'territoryId required' });
    }
    const territory = await Territory.findByPk(territoryId);
    if (!territory) return res.status(404).json({ message: 'Territory not found' });
    const defenderIds = await getDefenderUserIds(territory);
    if (defenderIds.length === 0) {
      return res.status(400).json({ message: 'Province is not claimed' });
    }
    if (defenderIds.includes(req.userId)) {
      return res.status(400).json({ message: 'Cannot siege your own territory' });
    }
    const attackerUser = await User.findByPk(req.userId, { attributes: ['id', 'allianceId'] });
    if (territory.allianceOwnerId && attackerUser && attackerUser.allianceId === territory.allianceOwnerId) {
      return res.status(400).json({ message: 'Cannot siege territory held by your own alliance' });
    }
    if (territory.ownerId && attackerUser && attackerUser.allianceId) {
      const ownerU = await User.findByPk(territory.ownerId, { attributes: ['allianceId'] });
      if (ownerU && ownerU.allianceId === attackerUser.allianceId) {
        return res.status(400).json({ message: 'Cannot siege a province held by a member of your alliance' });
      }
    }
    const war = await userAtWarOnTerritory(req.userId, territory);
    if (!war) {
      return res.status(400).json({ message: 'You must be at war with the holder of this province (personal or alliance war)' });
    }
    const userRow = await User.findByPk(req.userId);
    if (!userRow) return res.status(404).json({ message: 'User not found' });
    tickUserDissent(userRow);
    const launch = await evaluateSiegeLaunch(userRow, territory);
    if (!launch.ok) {
      await userRow.save();
      return res.status(400).json({
        message: typeof launch.hints === 'string' ? launch.hints : 'Cannot open siege from your current position — raise dissent or expand regionally.',
        dissent: launch.dissent,
        needDissent: launch.needDissent
      });
    }
    if (launch.dissentCost > 0) {
      userRow.dissent = Math.max(0, (typeof userRow.dissent === 'number' ? userRow.dissent : 0) - launch.dissentCost);
    }
    await userRow.save();

    const existing = await ProvinceBattle.findOne({
      where: { territoryId, status: 'active' }
    });
    if (existing) {
      return res.json({
        success: true,
        message: 'Battle already in progress',
        battle: {
          id: existing.id,
          attackerDamage: existing.attackerDamage,
          defenderDamage: existing.defenderDamage,
          endsAt: existing.endsAt
        }
      });
    }
    const now = new Date();
    const battle = await ProvinceBattle.create({
      territoryId,
      warId: war.id,
      initiatorId: req.userId,
      attackerDamage: 0,
      defenderDamage: 0,
      startedAt: now,
      endsAt: new Date(now.getTime() + BATTLE_DURATION_MS),
      status: 'active'
    });
    res.json({
      success: true,
      message: 'Battle started — higher damage after 24 hours wins the province',
      dissent: typeof userRow.dissent === 'number' ? userRow.dissent : 0,
      battle: {
        id: battle.id,
        attackerDamage: 0,
        defenderDamage: 0,
        endsAt: battle.endsAt
      }
    });
  } catch (error) {
    console.error('Battle start error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/war/battle/attack', authenticateToken, async (req, res) => {
  try {
    await resolveExpiredProvinceBattles();
    const { territoryId: rawTid, energy, weaponType } = req.body || {};
    const territoryId = parseInt(rawTid, 10);
    if (Number.isNaN(territoryId)) {
      return res.status(400).json({ message: 'territoryId required' });
    }
    const battle = await ProvinceBattle.findOne({
      where: { territoryId, status: 'active' }
    });
    if (!battle) {
      return res.status(400).json({ message: 'No active battle on this province' });
    }
    const territory = await Territory.findByPk(territoryId);
    if (!territory) return res.status(404).json({ message: 'Territory not found' });
    const role = await getUserBattleRole(req.userId, territory);
    if (!role) {
      return res.status(403).json({ message: 'You are not part of this battle' });
    }

    if (battle.warId) {
      const wref = await War.findByPk(battle.warId);
      if (!wref || wref.status !== 'active') {
        return res.status(400).json({ message: 'This war has ended — battle is no longer valid' });
      }
    }

    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    let damage = 0;

    if (weaponType != null && String(weaponType).trim() !== '') {
      const wt = String(weaponType).toLowerCase().trim();
      const def = WEAPON_DEFS[wt];
      if (!def) return res.status(400).json({ message: 'Invalid weaponType (rifle, artillery, missile)' });
      const w = normalizeWeapons(user.weapons);
      if ((w[wt] || 0) < 1) {
        return res.status(400).json({ message: 'You have no ' + wt + ' left' });
      }
      w[wt] -= 1;
      user.weapons = w;
      damage = def.damage;
    } else {
      const spend = energy != null ? parseInt(energy, 10) : ENERGY_ATTACK_COST;
      if (Number.isNaN(spend) || spend < ENERGY_ATTACK_COST) {
        return res.status(400).json({ message: 'Spend at least ' + ENERGY_ATTACK_COST + ' energy per attack' });
      }
      const r = getPlayerResources(user);
      if (r.energy < spend) {
        return res.status(400).json({ message: 'Not enough energy' });
      }
      const blocks = Math.floor(spend / ENERGY_ATTACK_COST);
      damage = blocks * DAMAGE_PER_ENERGY_BLOCK;
      deductResources(user, { energy: blocks * ENERGY_ATTACK_COST });
    }

    if (damage <= 0) {
      return res.status(400).json({ message: 'No damage dealt' });
    }

    const meta = normalizeContributors(battle.contributorsMeta);
    const sideKey = role === 'attacker' ? 'attackerIds' : 'defenderIds';
    if (!meta[sideKey].includes(user.id)) meta[sideKey].push(user.id);
    battle.contributorsMeta = meta;

    let mult = 1;
    const bonusTags = [];
    if (role === 'attacker') {
      const prox = await proximityDamageMultiplier(user.id, territory);
      mult *= prox.mult;
      if (prox.mult > 1.01) bonusTags.push('proximity');
      if (wref && wref.warType === 'alliance') {
        mult *= 1.07;
        bonusTags.push('alliance_war');
      }
    }
    const coop = await allianceStrikeMultiplier(meta[sideKey], user.allianceId);
    mult *= coop.mult;
    if (coop.mult > 1.01) bonusTags.push('allied_strikes');

    const finalDamage = Math.round(damage * mult * 100) / 100;

    if (role === 'attacker') {
      battle.attackerDamage = (Number(battle.attackerDamage) || 0) + finalDamage;
    } else {
      battle.defenderDamage = (Number(battle.defenderDamage) || 0) + finalDamage;
    }

    await user.save();
    await battle.save();

    const now = new Date();
    let resolved = null;
    if (battle.endsAt <= now) {
      resolved = await resolveOneProvinceBattle(battle);
    }

    res.json({
      success: true,
      baseDamage: damage,
      damageMultiplier: mult,
      damageBonuses: bonusTags,
      finalDamage,
      attackerDamage: battle.attackerDamage,
      defenderDamage: battle.defenderDamage,
      endsAt: battle.endsAt,
      resources: getPlayerResources(user),
      weapons: normalizeWeapons(user.weapons),
      resolved: resolved ? { winnerSide: resolved.winnerSide, territoryId: resolved.territoryId } : null
    });
  } catch (error) {
    console.error('Battle attack error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/weapons/buy', authenticateToken, async (req, res) => {
  try {
    const { weaponType, quantity: rawQ } = req.body || {};
    const wt = weaponType != null ? String(weaponType).toLowerCase().trim() : '';
    const def = WEAPON_DEFS[wt];
    if (!def) {
      return res.status(400).json({ message: 'weaponType must be rifle, artillery, or missile' });
    }
    const q = Math.min(99, Math.max(1, parseInt(rawQ, 10) || 1));
    const cost = def.price * q;
    const user = await User.findByPk(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const r = getPlayerResources(user);
    if (r.credits < cost) {
      return res.status(400).json({ message: 'Not enough credits (need ' + cost + ')' });
    }
    deductResources(user, { credits: cost });
    const w = normalizeWeapons(user.weapons);
    w[wt] = (w[wt] || 0) + q;
    user.weapons = w;
    await user.save();
    res.json({
      success: true,
      message: 'Purchased ' + q + ' ' + wt + '(s)',
      resources: getPlayerResources(user),
      weapons: normalizeWeapons(user.weapons)
    });
  } catch (error) {
    console.error('Weapons buy error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;