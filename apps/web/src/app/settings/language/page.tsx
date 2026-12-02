'use client';

import React from 'react';
import type { SupportedLocale } from '@aua/shared';
import { AppShell } from '../../../components/AppShell';
import { usePlatform } from '../../../context/PlatformContext';

export default function LanguageSettingsPage() {
  const { locale, setLocale, theme, setTheme, t } = usePlatform();

  return (
    <AppShell
      title={t.nav.languageSettings}
      subtitle="Language preference persists across dashboards, notifications, and default report generation."
    >
      <div className="max-w-xl aua-card p-6 space-y-6">
        <div className="space-y-2">
          <h2 className="font-bold text-sm">Platform & Default Report Language</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                { code: 'en', label: 'English (Default)' },
                { code: 'fr', label: 'Français' },
                { code: 'de', label: 'Deutsch' }
              ] as Array<{ code: SupportedLocale; label: string }>
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLocale(opt.code)}
                className={`min-h-[46px] rounded-xl border text-xs font-bold transition ${
                  locale === opt.code
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="font-bold text-sm">Color Theme</h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                theme === 'dark' ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {t.common.darkMode}
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                theme === 'light' ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {t.common.lightMode}
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
