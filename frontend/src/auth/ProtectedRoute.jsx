
import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { hasPermission } from "./permissions";

export function ProtectedRoute({ children }) {
  const { isAuthenticated, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="auth-loading">
        <p>Verifying your session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export function PermissionRoute({ permission, children }) {
  const { user, authLoading } = useAuth();

  if (authLoading) {
    return <div className="auth-loading">Loading...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!hasPermission(user.role, permission)) {
    return <Navigate to="/access-denied" replace />;
  }

  return children;
}
