import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { hasPermission } from "./permissions";

export function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export function PermissionRoute({ permission, children }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!hasPermission(user.role, permission)) {
    return <Navigate to="/access-denied" replace />;
  }

  return children;
}