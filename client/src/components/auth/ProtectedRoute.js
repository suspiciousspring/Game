import React from 'react';
import { Route, Redirect } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';

const ProtectedRoute = ({ component: Component, ...rest }) => {
  const { token, user } = useAuthStore();

  return (
    <Route
      {...rest}
      render={(props) => {
        if (!token || !user) {
          return <Redirect to="/login" />;
        }
        return <Component {...props} />;
      }}
    />
  );
};

export default ProtectedRoute;
