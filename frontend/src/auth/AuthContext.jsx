
import {
  createContext,
  useContext,
  useMemo,
  useState,
  useEffect,
  useCallback,
} from "react";

import { apiRequest, API_URL } from "../services/api.js";

const AuthContext = createContext(null);

function normalizeUser(data) {
  const employee = data.employee || data.user || data;

  return {
    id: employee.id,
    email: employee.email,
    name: employee.displayName || employee.display_name,
    role: employee.role,
    status:
      employee.isActive === false || employee.is_active === false
        ? "INACTIVE"
        : "ACTIVE",
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Verify an existing backend session when the application loads.
  const checkSession = useCallback(async () => {
    try {
      const data = await apiRequest("/api/auth/me");
      setUser(normalizeUser(data));
    } catch (error) {
      setUser(null);

      if (error.message !== "Authentication required.") {
        console.error("Session verification:", error.message);
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  // Microsoft handles authentication through a browser redirect.
  const loginWithMicrosoft = useCallback(() => {
    window.location.assign(`${API_URL}/api/auth/microsoft`);
  }, []);

  // End the backend session.
  const logout = useCallback(async () => {
    try {
      await apiRequest("/api/auth/logout", {
        method: "POST",
      });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      authLoading,
      isAuthenticated: Boolean(user),
      loginWithMicrosoft,
      logout,
      refreshUser: checkSession,
    }),
    [user, authLoading, loginWithMicrosoft, logout, checkSession]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
