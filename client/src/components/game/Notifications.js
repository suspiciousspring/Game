import React from 'react';
const Notifications = ({ onClose }) => (
  <div style={{ padding: 32 }}>
    <h3>Notifications</h3>
    <p>No notifications yet.</p>
    {onClose && <button onClick={onClose}>Close</button>}
  </div>
);
export default Notifications; 