import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Role, useAuth } from "../contexts/AuthContext";
import { roleHome } from "../lib/roles";

type ProtectedRouteProps = {
  children: React.ReactNode;
  roles: Role[];
};

export default function ProtectedRoute({
  children,
  roles,
}: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="app-loader">
        <div className="spinner" />
        <p>Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!roles.includes(user.role)) {
    return <Navigate to={roleHome[user.role] || "/unauthorized"} replace />;
  }

  return <>{children}</>;
}
