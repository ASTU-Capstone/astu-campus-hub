import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { apiRequest } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [expiresAt, setExpiresAt] = useState(null);
  const generation = useRef(0);
  const retry = useRef(null);

  const applySession = useCallback((data) => {
    generation.current++;
    clearTimeout(retry.current);
    setUser(data?.user ?? null);
    setExpiresAt(data?.expiresAt ?? null);
    setNotifications([]);
    setUnreadCount(0);
    setLoading(false);
    try { localStorage.removeItem('astu_campus_token'); } catch { /* Storage disabled */ }
  }, []);

  const loadNotifications = useCallback(async () => {
    const current = generation.current;
    try {
      const data = await apiRequest('/notifications');
      if (current !== generation.current) return;
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Keep the inbox during transient outages.
    }
  }, []);

  useEffect(() => {
    let active = true;
    let checking = false;
    async function restore() {
      if (checking) return;
      checking = true;
      const current = generation.current;
      let legacy;
      try { legacy = localStorage.getItem('astu_campus_token'); } catch { /* Cookies still work */ }
      try {
        let data;
        try {
          data = await apiRequest('/auth/me');
        } catch (error) {
          if (error.status !== 401 || !legacy) throw error;
          data = await apiRequest('/auth/session', {
            method: 'POST', headers: { Authorization: 'Bearer ' + legacy },
          });
        }
        if (active && current === generation.current) applySession(data);
      } catch (error) {
        if (!active || current !== generation.current) return;
        if (error.status === 401) applySession(null);
        else {
          setLoading(false);
          clearTimeout(retry.current);
          retry.current = setTimeout(restore, 5000);
        }
      } finally {
        checking = false;
      }
    }
    const sync = event => {
      if (event.key === 'astu_session_changed') restore();
    };
    restore();
    window.addEventListener('storage', sync);
    window.addEventListener('astu:check-session', restore);
    return () => {
      active = false;
      clearTimeout(retry.current);
      window.removeEventListener('storage', sync);
      window.removeEventListener('astu:check-session', restore);
    };
  }, [applySession]);

  useEffect(() => {
    if (!expiresAt) return;
    const expire = () => {
      if (Date.now() >= expiresAt) applySession(null);
    };
    const timer = setTimeout(expire, Math.max(0, expiresAt - Date.now()));
    window.addEventListener('pageshow', expire);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pageshow', expire);
    };
  }, [expiresAt, applySession]);

  useEffect(() => {
    if (!user?.id) return;
    loadNotifications();
    const timer = setInterval(loadNotifications, 60000);
    return () => clearInterval(timer);
  }, [user?.id, expiresAt, loadNotifications]);

  function updateSession(data) {
    applySession(data);
    try { localStorage.setItem('astu_session_changed', String(Date.now())); } catch { /* Optional tab sync */ }
  }

  const signIn = async (path, payload) => {
    const data = await apiRequest(path, { method: 'POST', body: JSON.stringify(payload) });
    updateSession(data);
    return data.user;
  };
  const login = (identifier, password) => signIn('/auth/login', { identifier, password });
  const register = payload => signIn('/auth/register', payload);

  const logout = async () => {
    await apiRequest('/auth/logout', { method: 'POST' });
    updateSession(null);
  };

  const markNotificationRead = async (id) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    await loadNotifications();
  };

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    await loadNotifications();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        register,
        logout,
        notifications,
        unreadCount,
        loadNotifications,
        markNotificationRead,
        markAllRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
