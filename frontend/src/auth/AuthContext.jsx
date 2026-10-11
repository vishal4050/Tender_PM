import { createContext, useContext, useMemo, useState } from "react";
import { ROLES } from "./roles";

const AuthContext = createContext(null);

const MOCK_USERS = [
  {
    id: "user-001",
    email: "leader@company.com",
    name: "System Leader",
    role: ROLES.LEADER,
    status: "ACTIVE",
  },
  {
    id: "user-002",
    email: "manager@company.com",
    name: "Manager One",
    role: ROLES.MANAGER,
    status: "ACTIVE",
  },
  {
    id: "user-003",
    email: "support@company.com",
    name: "Support Staff One",
    role: ROLES.SUPPORT_STAFF,
    status: "ACTIVE",
  },
];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  function login(email) {
    const normalizedEmail = email.trim().toLowerCase();

    const foundUser = MOCK_USERS.find(
      (item) => item.email.toLowerCase() === normalizedEmail
    );

    if (!foundUser) {
      throw new Error("No active user found with this official email ID.");
    }

    if (foundUser.status !== "ACTIVE") {
      throw new Error("This user account is not active.");
    }

    setUser(foundUser);

    return foundUser;
  }

  function logout() {
    setUser(null);
  }

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      login,
      logout,
    }),
    [user]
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