# Nexus Dominion

A post-apocalyptic strategy MMO where players rebuild civilization through strategic alliances, resource management, and territorial control in a world where the Nexus Core - a mysterious energy source - influences global events.

## 🌍 Game Concept

**Nexus Dominion** is a unique browser-based strategy game set in a post-apocalyptic world where players compete to rebuild civilization. Unlike traditional strategy games, Nexus Dominion features a unique "Nexus Core" system where players can influence global events through a shared energy grid, creating dynamic world-changing events that affect all players.

### Key Features

#### 🏛️ **Career System**
- **Soldier**: Combat specialists with enhanced battle capabilities
- **Entrepreneur**: Economic leaders with resource production bonuses
- **Trader**: Commerce experts with trading advantages
- **Politician**: Diplomatic leaders with alliance and territory management skills

#### ⚡ **Nexus Core System** (Unique Feature)
- Global energy grid that all players can interact with
- Donate energy to gain influence and affect world events
- Extract energy for personal use
- Influence global events that impact all territories
- Dynamic weather patterns and environmental changes

#### 🗺️ **Territory Management**
- Multiple territory types: Urban, Rural, Industrial, Military, Trading, Resource
- Building system with factories, farms, power plants, research labs, etc.
- Population management with happiness and loyalty systems
- Environmental factors: pollution, radiation, weather effects

#### ⚔️ **Combat & Alliances**
- Strategic battles with fog-of-war elements
- Alliance system with shared resources and territory control
- Political positions: President, Ministers, Councilors
- Territory capture and control mechanics

#### 🌦️ **Dynamic World Events**
- Global events that affect all territories
- Weather patterns that impact resource production
- Radiation storms, resource booms, alliance challenges
- Player-driven economy and trade routes

## 🚀 Getting Started

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd nexus-dominion
   ```

2. **Install dependencies**
   ```bash
   # Install server dependencies
   npm install
   
   # Install client dependencies
   cd client
   npm install
   cd ..
   ```

3. **Environment Setup**
   Create a `.env` file in the root directory:
   ```env
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   PORT=5000
   NODE_ENV=development
   CLIENT_URL=http://localhost:3000
   ```

4. **Start the development servers**
   ```bash
   # Start both server and client
   npm run dev
   
   # Or start them separately:
   npm run server  # Backend on port 5000
   npm run client  # Frontend on port 3000
   ```

5. **Access the game**
   - Open your browser to `http://localhost:3000`
   - Register a new account or login
   - Start playing!

## 🎮 How to Play

### Getting Started
1. **Create an Account**: Choose your career path and starting territory
2. **Explore Territories**: Move between territories to collect resources
3. **Build Infrastructure**: Construct buildings to improve territory production
4. **Join Alliances**: Form alliances with other players for mutual benefit
5. **Interact with Nexus Core**: Donate or extract energy to influence global events

### Core Mechanics

#### Resource Management
- **Credits**: Primary currency for building and trading
- **Energy**: Powers buildings and can be donated to Nexus Core
- **Materials**: Used for construction and upgrades
- **Influence**: Gained through Nexus Core interactions

#### Territory Control
- Each territory has unique characteristics and production rates
- Build structures to improve efficiency
- Manage population happiness and loyalty
- Control environmental factors

#### Combat System
- Strategic battles based on player skills and territory defense
- Alliance warfare and territory capture
- Fog-of-war mechanics for tactical gameplay

#### Nexus Core Interactions
- **Donate Energy**: Contribute to global energy grid for influence
- **Extract Energy**: Take energy for personal use
- **Influence Events**: Use influence to affect global conditions

## 🏗️ Technical Architecture

### Backend (Node.js/Express)
- **SQLite**: Lightweight database with Sequelize ORM
- **Socket.IO**: Real-time communication
- **JWT**: Authentication and session management
- **Game Engine**: Custom game logic and state management

### Frontend (React)
- **React 18**: Modern UI framework
- **Styled Components**: CSS-in-JS styling
- **Framer Motion**: Smooth animations
- **Zustand**: State management
- **Socket.IO Client**: Real-time updates

### Key Components
- **GameManager**: Core game logic and state updates
- **SocketManager**: Real-time communication handling
- **Nexus Core System**: Unique global energy management
- **Territory System**: Dynamic territory management
- **Alliance System**: Player cooperation mechanics

## 🎯 Unique Features

### 1. Nexus Core System
The game's signature feature - a global energy grid that all players can interact with:
- Donate energy to gain influence
- Extract energy for personal use
- Influence global events that affect all players
- Dynamic energy regeneration and distribution

### 2. Dynamic World Events
- Random global events that impact all territories
- Weather patterns affecting resource production
- Player-driven economy with real-time fluctuations
- Alliance challenges and competitions

### 3. Post-Apocalyptic Theme
- Unique visual design with cyberpunk/post-apocalyptic aesthetics
- Environmental hazards and radiation effects
- Territory types reflecting different survival strategies
- Atmospheric storytelling through world events

### 4. Real-Time Strategy
- Live updates and real-time combat
- Dynamic territory control and resource management
- Alliance warfare with real-time coordination
- Global events affecting all players simultaneously

## 🛠️ Development

### Project Structure
```
nexus-dominion/
├── server/                 # Backend code
│   ├── models/            # Database models
│   ├── routes/            # API routes
│   ├── services/          # Game logic services
│   └── index.js           # Server entry point
├── client/                # Frontend code
│   ├── src/
│   │   ├── components/    # React components
│   │   ├── stores/        # State management
│   │   └── App.js         # Main app component
│   └── package.json
├── package.json           # Root package.json
└── README.md
```

### Available Scripts
- `npm run dev`: Start both server and client in development
- `npm run server`: Start backend server only
- `npm run client`: Start frontend client only
- `npm run build`: Build production version
- `npm run install-all`: Install all dependencies

## 🎨 Design Philosophy

Nexus Dominion combines elements from:
- **Strategy Games**: Territory control and resource management
- **MMO Elements**: Real-time multiplayer interaction
- **Unique Mechanics**: Nexus Core system and global events
- **Post-Apocalyptic Setting**: Atmospheric world-building

The game emphasizes:
- **Player Agency**: Your actions directly impact the world
- **Cooperation**: Alliance system encourages teamwork
- **Strategy**: Multiple paths to success
- **Dynamic World**: Ever-changing conditions and events

## 🚧 Future Development

Planned features:
- Mobile app version
- Advanced combat mechanics
- More territory types and buildings
- Enhanced alliance features
- Player-created content system
- Advanced Nexus Core interactions

## 📝 License

This project is licensed under the MIT License.

---

**Welcome to Nexus Dominion - where your choices shape the future of civilization!** 🌍⚡ 