import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  fetchUserProfile,
  loginAccount,
  logoutAccount,
  registerAccount,
  resetUserSyncToken,
  USE_MOCK,
} from '../services/api';
import type { UserProfile } from '../types';

const TOKEN_STORAGE_KEY = 'aw_next_jwt_token';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string, turnstileToken?: string) => Promise<void>;
  register: (payload: {
    username: string;
    email: string;
    emailCode: string;
    nickname: string;
    password: string;
    turnstileToken?: string;
  }) => Promise<void>;
  enterDemoSession: () => Promise<void>;
  logout: () => void;
  regenerateSyncToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    // 只有存在登录 Token 时才自动恢复会话；未登录访问默认展示门户主页
    if (!savedToken) {
      setLoading(false);
      return;
    }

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

  const register = async (payload: {
    username: string;
    email: string;
    emailCode: string;
    nickname: string;
    password: string;
    turnstileToken?: string;
  }) => {
    const session = await registerAccount(payload);
    setUser(session.user);
  };

  const enterDemoSession = async () => {
    if (!USE_MOCK) return;
    const session = await loginAccount({
      username: 'nightowl_hunter',
      password: 'demo123456',
      turnstileToken: 'local_dev_turnstile_token',
    });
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
        enterDemoSession,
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
