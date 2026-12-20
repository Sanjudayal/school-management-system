import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setCsrfToken } from '../../services/apiClient.js';
import * as authApi from './authApi.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [initializationError, setInitializationError] = useState('');

  const refreshSession = useCallback(async () => {
    setInitializationError('');
    try {
      const currentUser = await authApi.getCurrentUser();
      if (currentUser) {
        await authApi.getCsrfToken();
      } else {
        setCsrfToken(null);
      }
      setUser(currentUser);
      return currentUser;
    } catch (error) {
      if (error.response?.status === 401) {
        setUser(null);
        setCsrfToken(null);
        return null;
      }
      setCsrfToken(null);
      setInitializationError(error.response?.data?.message || 'Unable to restore authentication.');
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    refreshSession().finally(() => {
      if (active) setIsInitializing(false);
    });
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const login = useCallback(async (email, password) => {
    const authenticatedUser = await authApi.login(email.trim(), password);
    setUser(authenticatedUser);
    setInitializationError('');
    return authenticatedUser;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    await authApi.changePassword(currentPassword, newPassword);
    setUser(null);
  }, []);

  const value = useMemo(() => ({
    user,
    isAuthenticated: Boolean(user),
    status: isInitializing ? 'initializing' : user ? 'authenticated' : 'unauthenticated',
    isInitializing,
    initializationError,
    login,
    logout,
    changePassword,
    refreshSession,
  }), [changePassword, initializationError, isInitializing, login, logout, refreshSession, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
