import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  fetchUserProfile,
  loginAccount,
  logoutAccount,
  registerAccount,
  resetUserSyncToken,
} from '../services/api';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string, turnstileToken?: string) => Promise<void>;
  register: (
    username: string,
    nickname: string,
    password: string,
    turnstileToken?: string,
  ) => Promise<void>;
  logout: () => void;
  regenerateSyncToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchUserProfile()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = async (username: string, password: string, turnstileToken?: string) => {
    const session = await loginAccount({ username, password, turnstileToken });
    setUser(session.user);
  };

  const register = async (
    username: string,
    nickname: string,
    password: string,
    turnstileToken?: string,
  ) => {
    const session = await registerAccount({ username, nickname, password, turnstileToken });
    setUser(session.user);
  };

  const logout = () => {
    logoutAccount();
    setUser(null);
  };

  const regenerateSyncToken = async () => {
    const res = await resetUserSyncToken();
    setUser((prev) =>
      prev ? { ...prev, syncToken: res.syncToken, lastSyncAt: res.updatedAt } : prev,
    );
    return res.syncToken;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        regenerateSyncToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内部使用');
  return ctx;
}
