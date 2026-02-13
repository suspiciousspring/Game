import React from 'react';
import { Route, Redirect } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';

const ProtectedRoute = ({ component: Component, ...rest }) => {
  const { token, user, authInitialized } = useAuthStore();

  return (
    <Route
      {...rest}
      render={(props) => {
        if (!authInitialized) {
          return <div style={{ padding: 40, textAlign: 'center', color: '#00d4ff' }}>Loading...</div>;
        }
        if (!token || !user) {
          return <Redirect to="/register" />;
        }
        return <Component {...props} />;
      }}
    />
  );
};

export default ProtectedRoute;
