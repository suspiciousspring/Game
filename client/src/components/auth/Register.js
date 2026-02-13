import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useHistory, Link } from 'react-router-dom';

function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [username, setUsername] = useState('');
  const [localError, setLocalError] = useState(null);
  const register = useAuthStore((state) => state.register);
  const error = useAuthStore((state) => state.error);
  const history = useHistory();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match');
      return;
    }
    const result = await register({ email, password, username });
    if (result.success) {
      history.push('/game');
    }
  };

  return (
    <div style={{ padding: 40 }}>
      <h2>Register</h2>
      <form onSubmit={handleSubmit}>
        <div>
          <label>Email:</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div>
          <label>Password:</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} />
        </div>
        <div>
          <label>Confirm Password:</label>
          <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
        </div>
        <div>
          <label>Username:</label>
          <input type="text" value={username} onChange={e => setUsername(e.target.value)} />
        </div>
        <button type="submit">Register</button>
        {(localError || error) && <div style={{ color: 'red' }}>{localError || error}</div>}
      </form>
      <p style={{ marginTop: 24 }}>
        Want to try out a demo? <Link to="/demo">Start demo here</Link> (requires demo server: <code>npm run demo-server</code>)
      </p>
    </div>
  );
}

export default Register; 