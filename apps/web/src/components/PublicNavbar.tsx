'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Menu, X, Sun, Moon, ArrowUpRight } from 'lucide-react';
import type { SupportedLocale } from '@aua/shared';
import { usePlatform } from '../context/PlatformContext';
import { VeliFactsLogo } from './VeliFactsLogo';

export function PublicNavbar() {
  const { locale, setLocale, theme, setTheme, t, user } = usePlatform();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 16);
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setScrollProgress(Math.min(100, Math.max(0, (y / docHeight) * 100)));
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'border-b border-zinc-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-[#05070d]/80 backdrop-blur-xl shadow-2xs'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      {/* Ultra-fine scroll progress bar */}
      <div className="h-[1.5px] w-full bg-transparent overflow-hidden">
        <div
          className="h-full bg-slate-900 dark:bg-white transition-all duration-150 ease-out"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center min-h-[44px] group">
          <VeliFactsLogo size="md" />
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-zinc-600 dark:text-zinc-400">
          <Link href="/" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
            {t.nav.home}
          </Link>
          <Link href="/features" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
            {t.nav.features}
          </Link>
          <Link href="/pricing" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
            {t.nav.pricing}
          </Link>
          <Link href="/help" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
            {t.nav.help}
          </Link>
        </nav>

        <div className="hidden md:flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-zinc-200/90 dark:border-white/10 bg-zinc-100/60 dark:bg-white/[0.03] p-0.5 text-[11px]">
            {(['en', 'fr', 'de'] as SupportedLocale[]).map((loc) => (
              <button
                key={loc}
                type="button"
                data-testid={`lang-${loc}`}
                onClick={() => setLocale(loc)}
                className={`px-2 py-1 rounded-md font-medium uppercase transition-all ${
                  locale === loc
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-2xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {loc}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-label="Toggle theme"
            data-testid="theme-toggle"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="w-8 h-8 rounded-lg border border-zinc-200/90 dark:border-white/10 flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.05] transition"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {user ? (
            <Link
              href="/dashboard"
              className="ml-1 px-3.5 py-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-[13px] font-medium hover:opacity-90 transition inline-flex items-center gap-1"
            >
              <span>{t.nav.dashboard}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <div className="flex items-center gap-1.5 ml-1">
              <Link
                href="/auth"
                className="px-3 py-1.5 rounded-lg text-[13px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition"
              >
                {t.nav.signIn}
              </Link>
              <Link
                href="/auth?mode=register"
                className="px-3.5 py-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-[13px] font-medium hover:opacity-90 transition"
              >
                {t.nav.getStarted}
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          aria-label="Open menu"
          data-testid="mobile-public-menu-btn"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden min-w-[44px] min-h-[44px] rounded-lg border border-zinc-200 dark:border-white/10 flex items-center justify-center text-zinc-700 dark:text-zinc-200"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-zinc-200 dark:border-white/10 bg-white dark:bg-[#0a0e17] px-4 py-4 space-y-3">
          <div className="flex flex-col space-y-1">
            <Link href="/" onClick={() => setMobileOpen(false)} className="py-2.5 text-sm font-medium">
              {t.nav.home}
            </Link>
            <Link href="/features" onClick={() => setMobileOpen(false)} className="py-2.5 text-sm font-medium">
              {t.nav.features}
            </Link>
            <Link href="/pricing" onClick={() => setMobileOpen(false)} className="py-2.5 text-sm font-medium">
              {t.nav.pricing}
            </Link>
            <Link href="/help" onClick={() => setMobileOpen(false)} className="py-2.5 text-sm font-medium">
              {t.nav.help}
            </Link>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-white/10">
            <div className="flex items-center gap-1">
              {(['en', 'fr', 'de'] as SupportedLocale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-bold uppercase ${
                    locale === loc
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-800'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1.5"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {theme === 'dark' ? t.common.lightMode : t.common.darkMode}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Link
              href="/auth"
              onClick={() => setMobileOpen(false)}
              className="min-h-[44px] rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-sm font-semibold"
            >
              {t.nav.signIn}
            </Link>
            <Link
              href="/auth?mode=register"
              onClick={() => setMobileOpen(false)}
              className="min-h-[44px] rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 flex items-center justify-center text-sm font-semibold"
            >
              {t.nav.getStarted}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
