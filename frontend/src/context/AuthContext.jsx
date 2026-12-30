import React, { createContext, useContext, useEffect, useState } from 'react';
import { portalApi } from '../api/portalApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('dacn_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('dacn_token');
    if (!token) {
      setLoading(false);
      return;
    }
    portalApi
      .me()
      .then((res) => {
        if (res?.user) {
          setUser(res.user);
          localStorage.setItem('dacn_user', JSON.stringify(res.user));
        }
      })
      .catch(() => {
        localStorage.removeItem('dacn_token');
        localStorage.removeItem('dacn_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    window.addEventListener('dacn:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('dacn:unauthorized', handleUnauthorized);
  }, []);

  const login = async ({ email, password, role }) => {
    const res = await portalApi.login({ email, password, role });
    localStorage.setItem('dacn_token', res.token);
    localStorage.setItem('dacn_user', JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    localStorage.removeItem('dacn_token');
    localStorage.removeItem('dacn_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}