'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  getDictionary,
  normalizeLocale,
  SupportedLocale,
  ThemeMode,
  TranslationDictionary
} from '@aua/shared';
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api';

interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  preferredLocale: SupportedLocale;
  themePreference: ThemeMode;
  mfaEnabled: boolean;
  isPlatformAdmin: boolean;
  onboardingCompleted: boolean;
}

interface TenantSummary {
  id: string;
  name: string;
  planTier: string;
  role: string;
  entitlements: Record<string, any>;
}

interface PlatformContextValue {
  locale: SupportedLocale;
  theme: ThemeMode;
  t: TranslationDictionary;
  user: UserProfile | null;
  tenant: TenantSummary | null;
  unreadNotifications: number;
  authLoading: boolean;
  setLocale: (loc: SupportedLocale) => Promise<void>;
  setTheme: (th: ThemeMode) => Promise<void>;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>('en');
  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tenant, setTenant] = useState<TenantSummary | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [authLoading, setAuthLoading] = useState(true);

  const applyDomPreferences = useCallback((loc: SupportedLocale, th: ThemeMode) => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = loc;
      if (th === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setTenant(null);
      setAuthLoading(false);
      return;
    }
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setTenant(data.tenant);
      setUnreadNotifications(data.unreadNotifications || 0);

      const savedLoc = window.localStorage.getItem('aua_locale');
      const effectiveLoc = normalizeLocale(savedLoc || data.user.preferredLocale);
      const savedTheme = window.localStorage.getItem('aua_theme') as ThemeMode | null;
      const effectiveTheme: ThemeMode =
        savedTheme === 'light' || savedTheme === 'dark'
          ? savedTheme
          : data.user.themePreference || 'light';

      setLocaleState(effectiveLoc);
      setThemeState(effectiveTheme);
      applyDomPreferences(effectiveLoc, effectiveTheme);
    } catch {
      setStoredToken(null);
      setUser(null);
      setTenant(null);
    } finally {
      setAuthLoading(false);
    }
  }, [applyDomPreferences]);

  useEffect(() => {
    const savedLoc = normalizeLocale(window.localStorage.getItem('aua_locale') || 'en');
    const savedTheme = (window.localStorage.getItem('aua_theme') as ThemeMode) || 'light';
    setLocaleState(savedLoc);
    setThemeState(savedTheme === 'dark' ? 'dark' : 'light');
    applyDomPreferences(savedLoc, savedTheme === 'dark' ? 'dark' : 'light');
    refreshAuth();
  }, [applyDomPreferences, refreshAuth]);

  const setLocale = async (loc: SupportedLocale) => {
    const clean = normalizeLocale(loc);
    setLocaleState(clean);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('aua_locale', clean);
    }
    applyDomPreferences(clean, theme);
    if (getStoredToken()) {
      await apiRequest('/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLocale: clean })
      }).catch(() => {});
    }
  };

  const setTheme = async (th: ThemeMode) => {
    setThemeState(th);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('aua_theme', th);
    }
    applyDomPreferences(locale, th);
    if (getStoredToken()) {
      await apiRequest('/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ themePreference: th })
      }).catch(() => {});
    }
  };

  const logout = async () => {
    await apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
    setStoredToken(null);
    setUser(null);
    setTenant(null);
  };

  return (
    <PlatformContext.Provider
      value={{
        locale,
        theme,
        t: getDictionary(locale),
        user,
        tenant,
        unreadNotifications,
        authLoading,
        setLocale,
        setTheme,
        refreshAuth,
        logout
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used within PlatformProvider');
  }
  return ctx;
}
