import React, { useEffect } from 'react';
import { BrowserRouter as Router, Route, Switch, Link, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import './App.css';
import Login from './components/auth/Login';
import Register from './components/auth/Register';
import DemoEntry from './components/auth/DemoEntry';
import GameLayout from './components/layout/GameLayout';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { useAuthStore } from './stores/authStore';

function AppContent() {
  const initializeAuth = useAuthStore((s) => s.initializeAuth);
  const location = useLocation();
  const inGame = location.pathname === '/game';

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  return (
    <>
      <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
      <div className="App">
        {!inGame && (
          <nav className="App-nav">
            <Link to="/">Home</Link>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </nav>
        )}
        <Switch>
          <Route exact path="/">
            <div className="App-header">
              <h1>Territory Rush</h1>
              <p>Conquer the world — claim territories, build alliances</p>
              {/* Game Preview Dashboard */}
              <div style={{
                maxWidth: '1200px',
                margin: '40px auto',
                padding: '20px',
                background: 'rgba(22, 34, 60, 0.85)',
                borderRadius: '12px',
                border: '2px solid #0f3460'
              }}>
                <h2 style={{ color: '#00d4ff', textAlign: 'center', marginBottom: '30px' }}>
                  Welcome to the Future
                </h2>
                {/* Feature Grid */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                  gap: '20px',
                  marginBottom: '30px'
                }}>
                  {/* World Map Preview */}
                  <div style={{
                    background: '#1a1a2e',
                    padding: '20px',
                    borderRadius: '8px',
                    border: '1px solid #0f3460'
                  }}>
                    <h3 style={{ color: '#00d4ff', marginBottom: '15px' }}>🌍 Global Warfare</h3>
                    <div style={{
                      height: '150px',
                      background: 'linear-gradient(135deg, #162130, #0f3460 100%)',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '15px'
                    }}>
                      <span style={{ color: '#e0e0e0', fontSize: '48px' }}>🗺️</span>
                    </div>
                    <p style={{ color: '#e0e0e0', fontSize: '14px' }}>
                      Conquer real-world territories on an interactive global map. Every country is a battleground.
                    </p>
                  </div>
                  {/* Nexus Core Preview */}
                  <div style={{
                    background: '#1a1a2e',
                    padding: '20px',
                    borderRadius: '8px',
                    border: '1px solid #0f3460'
                  }}>
                    <h3 style={{ color: '#00d4ff', marginBottom: '15px' }}>⚡ Nexus Core</h3>
                    <div style={{
                      height: '150px',
                      background: 'linear-gradient(135deg, #00ff00, #0099cc 100%)',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '15px'
                    }}>
                      <span style={{ color: '#fff', fontSize: 48 }}>⚡</span>
                    </div>
                    <p style={{ color: '#e0e0e0', fontSize: '14px' }}>
                      Build and control Nexus Cores to influence the global energy grid and dominate territories.
                    </p>
                  </div>
                  {/* Alliance System Preview */}
                  <div style={{
                    background: '#1a1a2e',
                    padding: '20px',
                    borderRadius: '8px',
                    border: '1px solid #0f3460'
                  }}>
                    <h3 style={{ color: '#00d4ff', marginBottom: '15px' }}>🤝 Alliances</h3>
                    <div style={{
                      height: '150px',
                      background: 'linear-gradient(135deg, #4ecdc4, #44a08d 100%)',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '15px'
                    }}>
                      <span style={{ color: '#fff', fontSize: 48 }}>🤝</span>
                    </div>
                    <p style={{ color: '#e0e0e0', fontSize: '14px' }}>
                      Form powerful alliances with other players to dominate regions and control resources.
                    </p>
                  </div>
                </div>
                {/* Game Stats Preview */}
                <div style={{
                  background: '#1a1a2e',
                  padding: '20px',
                  borderRadius: '8px',
                  border: '1px solid #0f3460',
                  marginBottom: '30px'
                }}>
                  <h3 style={{ color: '#00d4ff', textAlign: 'center', marginBottom: '20px' }}>
                    Live Game Statistics
                  </h3>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '20px',
                    textAlign: 'center'
                  }}>
                    <div>
                      <div style={{ fontSize: '32px', color: '#00d4ff', fontWeight: 'bold' }}>1,247</div>
                      <div style={{ color: '#e0e0e0', fontSize: '14px' }}>Active Players</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '32px', color: '#00d4ff', fontWeight: 'bold' }}>23</div>
                      <div style={{ color: '#e0e0e0', fontSize: '14px' }}>Active Alliances</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '32px', color: '#00d4ff', fontWeight: 'bold' }}>195</div>
                      <div style={{ color: '#e0e0e0', fontSize: '14px' }}>Controlled Territories</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '32px', color: '#00d4ff', fontWeight: 'bold' }}>7</div>
                      <div style={{ color: '#e0e0e0', fontSize: '14px' }}>World Events</div>
                    </div>
                  </div>
                </div>
                {/* Call to Action */}
                <div style={{ textAlign: 'center' }}>
                  <Link to="/register" style={{
                    display: 'inline-block',
                    background: 'linear-gradient(135deg, #00ff00, #0099cc 100%)',
                    color: '#fff',
                    padding: '15px 30px',
                    borderRadius: '8px',
                    textDecoration: 'none',
                    fontSize: '18px',
                    fontWeight: 'bold',
                    marginRight: '15px',
                    transition: 'transform 0.2s'
                  }}>
                    Join the Battle
                  </Link>
                  <Link to="/demo" style={{
                    display: 'inline-block',
                    background: 'rgba(0,212,255,0.1)',
                    color: '#00d4ff',
                    padding: '15px 30px',
                    borderRadius: '8px',
                    textDecoration: 'none',
                    fontSize: '18px',
                    fontWeight: 'bold',
                    border: '2px solid #00d4ff',
                    transition: 'background 0.2s'
                  }}>
                    Try Demo
                  </Link>
                </div>
              </div>
            </div>
          </Route>
          <Route path="/login">
            <Login />
          </Route>
          <Route path="/register">
            <Register />
          </Route>
          <Route path="/demo">
            <DemoEntry />
          </Route>
          <ProtectedRoute path="/game" component={GameLayout} />
        </Switch>
      </div>
    </>
  );
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}

export default App; 