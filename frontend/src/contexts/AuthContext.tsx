import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiGet, apiPost, setToken, getToken, UNAUTHORIZED_EVENT } from '@/lib/api';
import type { User } from '@/types';

interface RegisterPayload {
  name: string;
  username: string;
  email: string;
  password: string;
  password_confirmation: string;
  country?: string;
  region?: string;
}

export class TwoFactorRequiredError extends Error {
  readonly twoFactorToken: string;

  constructor(twoFactorToken: string) {
    super('Two-factor verification required.');
    this.name = 'TwoFactorRequiredError';
    this.twoFactorToken = twoFactorToken;
  }
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isOrganizer: boolean;
  hasRole: (...roles: string[]) => boolean;
  login: (identifier: string, password: string) => Promise<User>;
  loginWithTwoFactor: (twoFactorToken: string, code: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const me = await apiGet<User>('/me');
      setUser(me);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();

    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (identifier: string, password: string) => {
    const data = await apiPost<{ token?: string; user?: User; two_factor_required?: boolean; two_factor_token?: string }>(
      '/login',
      { identifier, password },
    );

    if (data.two_factor_required && data.two_factor_token) {
      throw new TwoFactorRequiredError(data.two_factor_token);
    }

    setToken(data.token ?? null);
    setUser(data.user ?? null);
    return data.user as User;
  }, []);

  const loginWithTwoFactor = useCallback(async (twoFactorToken: string, code: string) => {
    const trimmed = code.trim();
    const payload = /^\d{6}$/.test(trimmed)
      ? { two_factor_token: twoFactorToken, code: trimmed }
      : { two_factor_token: twoFactorToken, recovery_code: trimmed };

    const data = await apiPost<{ token: string; user: User }>('/two-factor/login', payload);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const data = await apiPost<{ token: string; user: User }>('/register', payload);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiPost('/logout');
    } catch {
      // Session may already be invalid — clear locally anyway.
    }
    setToken(null);
    setUser(null);
  }, []);

  const hasRole = useCallback(
    (...roles: string[]) => {
      if (!user?.roles) return false;
      return roles.some((role) => user.roles?.includes(role));
    },
    [user],
  );

  const isAdmin = Boolean(user?.roles?.some((role) => role === 'admin' || role === 'super_admin'));
  const isOrganizer = isAdmin || Boolean(user?.roles?.includes('organizer'));

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      isAdmin,
      isOrganizer,
      hasRole,
      login,
      loginWithTwoFactor,
      register,
      logout,
      refresh,
    }),
    [user, loading, isAdmin, isOrganizer, hasRole, login, loginWithTwoFactor, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
