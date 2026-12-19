import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    email: string;
    username: string;
    full_name: string;
    password: string;
  }) => Promise<AuthUser>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('hobbyroom_access_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data);
    } catch {
      localStorage.removeItem('hobbyroom_access_token');
      localStorage.removeItem('hobbyroom_refresh_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (identifier: string, password: string) => {
    const res = await api.post('/auth/login', { identifier, password });
    const { access_token, refresh_token, user: loggedUser } = res.data.data;
    localStorage.setItem('hobbyroom_access_token', access_token);
    localStorage.setItem('hobbyroom_refresh_token', refresh_token);
    setUser(loggedUser);
    return loggedUser as AuthUser;
  };

  const register = async (payload: {
    email: string;
    username: string;
    full_name: string;
    password: string;
  }) => {
    const res = await api.post('/auth/register', payload);
    const { access_token, refresh_token, user: newUser } = res.data.data;
    localStorage.setItem('hobbyroom_access_token', access_token);
    localStorage.setItem('hobbyroom_refresh_token', refresh_token);
    setUser(newUser);
    return newUser as AuthUser;
  };

  const logout = () => {
    api.post('/auth/logout').catch(() => {});
    localStorage.removeItem('hobbyroom_access_token');
    localStorage.removeItem('hobbyroom_refresh_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
