import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { LoginInput, PermissionKey, RegisterInput, User } from "@pulse/shared";
import * as authApi from "../api/auth.js";
import { getToken, setToken } from "../api/client.js";

interface AuthContextValue {
  user: User | null;
  permissions: Set<string>;
  isLoading: boolean;
  hasPermission: (key: PermissionKey) => boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setIsLoading(false);
      return;
    }
    authApi
      .fetchMe()
      .then(({ user, permissions }) => {
        setUser(user);
        setPermissions(new Set(permissions));
      })
      .catch(() => setToken(null))
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const { token, user, permissions } = await authApi.login(input);
    setToken(token);
    setUser(user);
    setPermissions(new Set(permissions));
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const { token, user, permissions } = await authApi.register(input);
    setToken(token);
    setUser(user);
    setPermissions(new Set(permissions));
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setPermissions(new Set());
  }, []);

  const hasPermission = useCallback((key: PermissionKey) => permissions.has(key), [permissions]);

  const value = useMemo(
    () => ({ user, permissions, isLoading, hasPermission, login, register, logout }),
    [user, permissions, isLoading, hasPermission, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
