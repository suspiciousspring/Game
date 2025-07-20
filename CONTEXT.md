# Context: Build a strategy MMO like War Era

This document provides the context for building a multiplayer web-based geopolitical / strategy game similar to War Era (https://app.warera.io). Use this when designing, planning, or generating code.

---

## 1. Game Overview
- Browser-based, cross-platform (desktop + mobile).
- Free-to-play, no microtransactions or pay-to-win.
- Real-world countries or PU territories.
- Persistent timeline with dynamic events and territory control.

## 2. Core Systems

### 2.1 Characters & Roles
- Career paths: soldier, entrepreneur, trader, politician.
- Character progression via skills, traits, rankings.

### 2.2 Combat System
- Strategic battles with fog-of-war map.
- Allies, factions, country wars, territory capture.

### 2.3 Economy & Trade
- Resource production and trading.
- Company founding, job creation, player-driven economy.

### 2.4 Political System
- Election mechanics for president/ministers.
- Law and tax proposal, voting system, legislation effects.

### 2.5 Global Events & Alliances
- Events influencing territories and nations.
- Diplomatic alliances and interactions.

### 2.6 Community Content
- In-game newspapers, player articles, voting on featured content.

## 3. UI & Tech
- Responsive web UI (React).
- Interactive world map with fog-of-war.
- Dashboard for personal stats, economy, politics.

## 4. Infrastructure
- Backend with user accounts, roles, matchmaking, persistent world states.
- Real-time updates (WebSockets/Realtime DB).
- Scalable server cluster for global userbase.

## 5. Metrics & Progression
- Global leaderboard: military strength, wealth, political offices.
- Country-level stats (GDP, population, war casualties).

---

## 4. Sample Use-Cases of Cursor
- “Create schema for user profiles with roles and skills.”
- “Generate React component for interactive world map with fog-of-war layer.”
- “Write API endpoint for company creation and resource production tracking.”
- “Design election workflow: proposals, vote casting, result resolution.”

---

## 5. Constraints & Non-Goals
- MVP excludes in-game purchases.
- Use real-time updates rather than turn-based.
- Focus MVP on one country or simulated region.

---

## 6. Dev Workflow Suggestions
- Phase 1: Role system + user progression.
- Phase 2: Economy simulation + UI dashboards.
- Phase 3: Combat and territory map.
- Phase 4: Political/election system.
- Phase 5: Global events + community journalism.

---

You can refer back to this document to keep project scope aligned when asking Cursor AI tasks.
