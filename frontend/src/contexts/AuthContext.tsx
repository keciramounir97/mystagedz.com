import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { apiRequest } from "../lib/api";

export type Role = "ADMIN_RH" | "STUDENT" | "ENCADREUR";

export type User = {
  id: number;
  email: string;
  username: string;
  role: Role;
  firstName: string;
  lastName: string;
  isActive: boolean;
};

type RegisterInput = {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  password: string;
  confirmPassword: string;
  role: Role;
};

type AuthPayload = {
  user: Partial<User> & { role?: string };
  accessToken?: string;
  refreshToken?: string;
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<User | null>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const USER_STORAGE_KEY = "stagehub_user";
const TOKEN_STORAGE_KEY = "stagehub_token";
const REFRESH_TOKEN_STORAGE_KEY = "stagehub_refresh_token";

function normalizeRole(role?: string): Role {
  if (role === "ADMIN_RH" || role === "STUDENT" || role === "ENCADREUR") {
    return role;
  }
  if (role === "super_admin" || role === "moderator") {
    return "ADMIN_RH";
  }
  if (role === "admin" || role === "supervisor") {
    return "ENCADREUR";
  }
  return "STUDENT";
}

function normalizeUser(raw: Partial<User> & { role?: string }): User {
  const role = normalizeRole(raw.role);
  return {
    id: Number(raw.id || 0),
    email: raw.email || "",
    username: raw.username || "",
    firstName: raw.firstName || "",
    lastName: raw.lastName || "",
    isActive: raw.isActive !== false,
    role,
  };
}

function readStoredUser() {
  const saved = localStorage.getItem(USER_STORAGE_KEY);
  if (!saved) {
    return null;
  }

  try {
    return normalizeUser(JSON.parse(saved));
  } catch {
    localStorage.removeItem(USER_STORAGE_KEY);
    return null;
  }
}

function storeAuth(payload: AuthPayload) {
  if (payload.accessToken) {
    localStorage.setItem(TOKEN_STORAGE_KEY, payload.accessToken);
  }
  if (payload.refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, payload.refreshToken);
  }
  if (payload.user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(normalizeUser(payload.user)));
  }
}

function clearAuthStorage() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readStoredUser());
  const [loading, setLoading] = useState(true);

  const refreshProfile = async () => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const payload = await apiRequest<{ user: Partial<User> & { role?: string } }>(
        "/auth/me",
      );
      const nextUser = normalizeUser(payload.user);
      setUser(nextUser);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
      return nextUser;
    } catch {
      clearAuthStorage();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshProfile();
  }, []);

  const login = async (email: string, password: string) => {
    const payload = await apiRequest<AuthPayload>("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    storeAuth(payload);
    const nextUser = normalizeUser(payload.user);
    setUser(nextUser);
    return nextUser;
  };

  const register = async (input: RegisterInput) => {
    await apiRequest<AuthPayload>("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  };

  const requestPasswordReset = async (email: string) => {
    await apiRequest("/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
  };

  const logout = async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Clear local session even if the backend session is already invalid.
    } finally {
      clearAuthStorage();
      setUser(null);
    }
  };

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      requestPasswordReset,
      logout,
      refreshProfile,
    }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
