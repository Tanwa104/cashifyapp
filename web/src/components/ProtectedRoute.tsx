import React from 'react';
import { Navigate } from 'react-router-dom';
import { UserRole, useAuth } from '../context/AuthContext';

export function ProtectedRoute({
  roles,
  loginPath,
  children,
}: {
  roles: UserRole[];
  loginPath: string;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="card">Loading session...</div>;
  }

  if (!user || !roles.includes(user.role)) {
    return <Navigate to={loginPath} replace />;
  }

  return <>{children}</>;
}
