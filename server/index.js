const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const { sequelize } = require('./config/database');
const authRoutes = require('./routes/auth');
const gameRoutes = require('./routes/game');
const userRoutes = require('./routes/user');
const worldRoutes = require('./routes/world');

const GameManager = require('./services/GameManager');
const SocketManager = require('./services/SocketManager');

// Import models
const User = require('./models/User');
const Territory = require('./models/Territory');
const Alliance = require('./models/Alliance');

// Set up associations
const models = { User, Territory, Alliance };
Object.values(models).forEach(model => {
  if (model.associate) {
    model.associate(models);
  }
});

const app = express();
app.use(cors()); // Enable CORS for all origins
app.use(express.json()); // Enable JSON body parsing

// Top-level logging middleware
app.use((req, res, next) => {
  console.log(`[${req.method}] ${req.url}`);
  next();
});

const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:3000",
  credentials: true
}));

// Rate limiting - generous for gameplay (claiming, building, etc. can trigger many requests)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500, // 500 requests per 15 min per IP
  message: { success: false, message: 'Too many requests; please wait a moment.' }
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/game', gameRoutes);
app.use('/api/user', userRoutes);
app.use('/api/world', worldRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Initialize database and start server
async function initializeServer() {
  try {
    // Test database connection
    await sequelize.authenticate();
    console.log('Connected to SQLite database');
    
    // Sync database models
    await sequelize.sync({ force: true }); // Set force: true to recreate tables (dev only)
    console.log('Database models synchronized');

    // Seed countries and provinces
    await Territory.seedCountriesAndProvinces();
    console.log('Seeded countries and provinces');

    // Initialize game services
    const gameManager = new GameManager(io);
    app.set('gameManager', gameManager);
    const socketManager = new SocketManager(io, gameManager);
    
    // Start game manager
    gameManager.initialize();
    
    const PORT = process.env.PORT || 5000;
    server.listen(PORT, () => {
      console.log(`Territory Rush server running on port ${PORT}`);
    });
    
  } catch (error) {
    console.error('Database connection error:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully');
  await sequelize.close();
  server.close(() => {
    console.log('Process terminated');
    process.exit(0);
  });
});

// Initialize server
initializeServer(); 