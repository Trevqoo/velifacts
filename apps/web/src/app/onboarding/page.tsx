'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import type { SupportedLocale } from '@aua/shared';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function OnboardingPage() {
  const { locale, setLocale, theme, setTheme, t, refreshAuth } = usePlatform();
  const router = useRouter();

  const handleFinish = async () => {
    await apiRequest('/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify({ onboardingCompleted: true })
    });
    await refreshAuth();
    router.push('/projects/new');
  };

  return (
    <AppShell title={t.onboarding.title} subtitle={t.onboarding.subtitle}>
      <div className="max-w-2xl aua-card p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <h2 className="font-bold text-sm uppercase tracking-wider text-slate-500">
            1. {t.nav.languageSettings}
          </h2>
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                { code: 'en', name: 'English' },
                { code: 'fr', name: 'Français' },
                { code: 'de', name: 'Deutsch' }
              ] as Array<{ code: SupportedLocale; name: string }>
            ).map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setLocale(item.code)}
                className={`min-h-[46px] rounded-xl border text-sm font-semibold transition ${
                  locale === item.code
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="font-bold text-sm uppercase tracking-wider text-slate-500">
            2. Interface Theme
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[46px] rounded-xl border text-sm font-semibold ${
                theme === 'dark'
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {t.common.darkMode}
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[46px] rounded-xl border text-sm font-semibold ${
                theme === 'light'
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {t.common.lightMode}
            </button>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-brand-500/10 border border-brand-500/25 text-xs leading-relaxed">
          {t.brand.disclaimer}
        </div>

        <button
          type="button"
          data-testid="onboarding-complete-btn"
          onClick={handleFinish}
          className="w-full min-h-[46px] rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-sm transition"
        >
          {t.onboarding.completeBtn}
        </button>
      </div>
    </AppShell>
  );
}
