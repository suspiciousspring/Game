import React, { useEffect } from 'react';
import { useHistory } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import toast from 'react-hot-toast';

export default function DemoEntry() {
  const history = useHistory();
  const enterDemoMode = useAuthStore(s => s.enterDemoMode);
  const error = useAuthStore(s => s.error);
  const isLoading = useAuthStore(s => s.isLoading);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const result = await enterDemoMode();
      if (mounted && result.success) {
        toast.success('Demo mode started! Try claiming territories.');
        history.replace('/game');
      } else if (mounted && result && !result.success) {
        toast.error(result.error || 'Demo failed');
        history.replace('/register');
      }
    })();
    return () => { mounted = false; };
  }, []);

  return (
    <div style={{ padding: 40, textAlign: 'center' }}>
      <h2>Starting Demo...</h2>
      {isLoading && <p>Connecting to demo server...</p>}
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <p style={{ fontSize: 14, color: '#888', marginTop: 20 }}>
        Make sure the demo server is running: <code>npm run demo-server</code>
      </p>
    </div>
  );
}
