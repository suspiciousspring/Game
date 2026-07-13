const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize'); // Import Op here
const User = require('../models/User');
const Territory = require('../models/Territory');
const Alliance = require('../models/Alliance');
const { isDisplayNameAllowed } = require('../config/allianceBlacklist');
const { tickUserDissent } = require('../services/dissentTick');

const router = express.Router();

// Ensure client always gets numeric resource values (no undefined)
function normalizeResources(resources) {
  const r = resources && typeof resources === 'object' ? resources : {};
  return {
    credits: typeof r.credits === 'number' ? r.credits : 0,
    energy: typeof r.energy === 'number' ? r.energy : 0,
    maxEnergy: typeof r.maxEnergy === 'number' ? r.maxEnergy : 500,
    food: typeof r.food === 'number' ? r.food : 0,
    technology: typeof r.technology === 'number' ? r.technology : 0,
    influence: typeof r.influence === 'number' ? r.influence : 0,
    lumber: typeof r.lumber === 'number' ? r.lumber : 0,
    supplies: typeof r.supplies === 'number' ? r.supplies : 0,
    essence: typeof r.essence === 'number' ? r.essence : 0
  };
}

function normalizeWeapons(w) {
  const o = w && typeof w === 'object' ? w : {};
  return {
    rifle: Math.max(0, Math.floor(Number(o.rifle) || 0)),
    artillery: Math.max(0, Math.floor(Number(o.artillery) || 0)),
    missile: Math.max(0, Math.floor(Number(o.missile) || 0))
  };
}

// Register new user
router.post('/register', async (req, res) => {
  console.log('Register request body:', req.body); // Log incoming register data
  try {
    const { username, email, password, career } = req.body;

    // Validate input
    if (!username || !email || !password) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({
      where: {
        [Op.or]: [{ email }, { username }]
      }
    });

    if (existingUser) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Create new user
    const user = await User.create({
      username,
      email,
      password,
      career: career || 'soldier'
    });

    // Set initial territory (Nexus City)
    const nexusCity = await Territory.findOne({ where: { name: 'Nexus City' } });
    if (nexusCity) {
      user.currentTerritoryId = nexusCity.id;
      await user.save();
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '7d' }
    );

    // Return user data (without password); resources normalized so client always has numbers
    const userResponse = {
      id: user.id,
      username: user.username,
      email: user.email,
      level: user.level,
      career: user.career,
      resources: normalizeResources(user.resources),
      weapons: normalizeWeapons(user.weapons),
      currentTerritoryId: user.currentTerritoryId,
      skills: user.skills,
      stats: user.stats,
      achievements: user.achievements || [],
      dissent: typeof user.dissent === 'number' ? user.dissent : 0
    };

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: userResponse
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Demo login - creates/finds demo user, returns token (for demo server)
router.post('/demo-login', async (req, res) => {
  try {
    let user = await User.findOne({ where: { email: 'demo@nexus-demo.local' } });
    if (!user) {
      user = await User.create({
        username: 'DemoPlayer',
        email: 'demo@nexus-demo.local',
        password: 'demo123456',
        career: 'soldier'
      });
    }
    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '24h' }
    );
    const userResponse = {
      id: user.id,
      username: user.username,
      email: user.email,
      level: user.level,
      career: user.career,
      resources: normalizeResources(user.resources),
      weapons: normalizeWeapons(user.weapons),
      currentTerritoryId: user.currentTerritoryId,
      country: user.country,
      skills: user.skills,
      stats: user.stats,
      avatar: user.avatar,
      achievements: user.achievements || [],
      dissent: typeof user.dissent === 'number' ? user.dissent : 0
    };
    res.json({ message: 'Demo login successful', token, user: userResponse });
  } catch (error) {
    console.error('Demo login error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Login user
router.post('/login', async (req, res) => {
  console.log('Login request body:', req.body); // Log incoming login data
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // Find user by email
    const user = await User.findOne({ 
      where: { email },
      include: [{ model: Territory, as: 'currentTerritory' }]
    });
    
    if (!user) {
      return res.status(400).json({ message: 'Invalid email' });
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(400).json({ message: 'Invalid password' });
    }

    // Update last active
    user.lastActive = new Date();
    tickUserDissent(user);
    await user.save();

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '7d' }
    );

    // Return user data (normalize resources so client always has numbers)
    const userResponse = {
      id: user.id,
      username: user.username,
      email: user.email,
      level: user.level,
      career: user.career,
      resources: normalizeResources(user.resources),
      weapons: normalizeWeapons(user.weapons),
      currentTerritoryId: user.currentTerritoryId,
      country: user.country,
      skills: user.skills,
      stats: user.stats,
      avatar: user.avatar,
      dissent: typeof user.dissent === 'number' ? user.dissent : 0
    };

    res.json({
      message: 'Login successful',
      token,
      user: userResponse
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Verify token middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key', (err, decoded) => {
    if (err) {
      return res.status(403).json({ message: 'Invalid token' });
    }
    req.userId = decoded.userId;
    next();
  });
};

// Get current user
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId, {
      include: [
        { model: Territory, as: 'currentTerritory' },
        { model: Alliance, as: 'alliance' },
        { model: Territory, as: 'ownedTerritories' }
      ]
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    tickUserDissent(user);
    await user.save();

    const userResponse = {
      id: user.id,
      username: user.username,
      email: user.email,
      level: user.level,
      career: user.career,
      resources: normalizeResources(user.resources),
      weapons: normalizeWeapons(user.weapons),
      currentTerritoryId: user.currentTerritoryId,
      country: user.country,
      countryName: user.countryName,
      countryColor: user.countryColor,
      ownedTerritories: user.ownedTerritories,
      alliance: user.alliance,
      skills: user.skills,
      stats: user.stats,
      avatar: user.avatar,
      settings: user.settings,
      faction: user.faction,
      politicalPositions: user.politicalPositions,
      achievements: user.achievements || [],
      dissent: typeof user.dissent === 'number' ? user.dissent : 0
    };

    res.json({ user: userResponse });

  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update user profile
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { avatar, settings, countryName, countryColor } = req.body;
    const user = await User.findByPk(req.userId);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Update allowed fields
    if (avatar) user.avatar = avatar;
    if (settings) user.settings = { ...user.settings, ...settings };
    if (countryName !== undefined) {
      const newCountryName = countryName === '' ? null : (countryName || null);
      if (newCountryName != null && newCountryName !== '' && !isDisplayNameAllowed(newCountryName)) {
        return res.status(400).json({ message: 'Country name is not allowed' });
      }
      user.countryName = newCountryName;
    }
    if (countryColor !== undefined) user.countryColor = countryColor === '' ? null : (countryColor || null);

    await user.save();

    res.json({ message: 'Profile updated successfully', user });

  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Change password
router.put('/password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findByPk(req.userId);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    res.json({ message: 'Password changed successfully' });

  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Logout (client-side token removal)
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.userId);
    if (user) {
      user.isOnline = false;
      user.lastActive = new Date();
      await user.save();
    }

    res.json({ message: 'Logged out successfully' });

  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router; 