import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  ApiError,
  api,
  clearStoredAuth,
  getStoredSessionUser,
  getStoredTokens,
  storeSessionUser,
  storeTokens,
  type SessionUser,
  type UserRole,
} from "@/lib/api";

interface AuthState {
  user: SessionUser | null;
  isReady: boolean;
  login: (email: string, password: string) => Promise<{ ok: true; role: UserRole } | { ok: false; error: string }>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isReady, setIsReady] = useState(false);

  const syncUser = async () => {
    const tokens = getStoredTokens();
    if (!tokens) {
      setUser(null);
      setIsReady(true);
      return;
    }

    try {
      const me = await api.getMe();
      setUser(me);
      storeSessionUser(me);
    } catch {
      clearStoredAuth();
      setUser(null);
    } finally {
      setIsReady(true);
    }
  };

  useEffect(() => {
    const cachedUser = getStoredSessionUser();
    if (cachedUser) {
      setUser(cachedUser);
    }
    void syncUser();
  }, []);

  const login: AuthState["login"] = async (email, password) => {
    try {
      const tokens = await api.login(email, password);
      storeTokens(tokens);
      const me = await api.getMe();
      storeSessionUser(me);
      setUser(me);
      setIsReady(true);
      return { ok: true, role: me.role };
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Unable to sign in";
      return { ok: false, error: message };
    }
  };

  const logout = () => {
    clearStoredAuth();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isReady, login, logout, refreshUser: syncUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
