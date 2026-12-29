import React, { createContext, useCallback, useContext, useState } from 'react';
import { api, setApiToken } from '../lib/api';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: { name: string; email: string; phone?: string; password: string }) => Promise<UserProfile>;
  adminSetup: (payload: { name: string; email: string; password: string }) => Promise<UserProfile>;
  adminPasscodeLogin: (passcode: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  updateProfile: (payload: { name: string; phone: string }) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const applySession = useCallback((nextToken: string, nextUser: UserProfile) => {
    setApiToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    setApiToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      applySession(res.token, res.user);
      return res.user;
    },
    [applySession]
  );

  const register = useCallback(
    async (payload: { name: string; email: string; phone?: string; password: string }) => {
      const res = await api.register(payload);
      applySession(res.token, res.user);
      return res.user;
    },
    [applySession]
  );

  const adminSetup = useCallback(
    async (payload: { name: string; email: string; password: string }) => {
      const res = await api.adminSetup(payload);
      applySession(res.token, res.user);
      return res.user;
    },
    [applySession]
  );

  const adminPasscodeLogin = useCallback(
    async (passcode: string) => {
      const res = await api.adminPasscodeLogin(passcode);
      applySession(res.token, res.user);
      return res.user;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless of network error
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const updateProfile = useCallback(async (payload: { name: string; phone: string }) => {
    const res = await api.updateProfile(payload);
    setUser(res.user);
    return res.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        isAdmin: user?.role === 'admin',
        login,
        register,
        adminSetup,
        adminPasscodeLogin,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
