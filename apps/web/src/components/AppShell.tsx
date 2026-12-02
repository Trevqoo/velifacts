'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { VeliFactsLogo } from './VeliFactsLogo';
import {
  ShieldCheck,
  LayoutDashboard,
  FolderGit2,
  PlayCircle,
  FlaskConical,
  KeyRound,
  Activity,
  SearchCheck,
  FileSpreadsheet,
  History,
  GitCompare,
  CalendarClock,
  Blocks,
  Bell,
  UserCog,
  Users,
  CreditCard,
  HelpCircle,
  ShieldAlert,
  Menu,
  X,
  Sun,
  Moon,
  LogOut
} from 'lucide-react';
import type { SupportedLocale } from '@aua/shared';
import { usePlatform } from '../context/PlatformContext';

export function AppShell({
  title,
  subtitle,
  actions,
  children
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, tenant, unreadNotifications, authLoading, locale, setLocale, theme, setTheme, t, logout } =
    usePlatform();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/auth');
    }
  }, [authLoading, user, router]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#060a13] text-slate-600 dark:text-slate-300 text-sm">
        {t.common.loading}
      </div>
    );
  }

  const navGroups = [
    {
      label: '1 · Pilotage & Cibles',
      items: [
        { href: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { href: '/projects', label: t.nav.projects, icon: FolderGit2 },
        { href: '/beta-testing', label: t.nav.betaTesting, icon: FlaskConical },
        { href: '/smart-access', label: t.nav.smartAccess, icon: KeyRound }
      ]
    },
    {
      label: '2 · Diagnostics & Exports',
      items: [
        { href: '/audits/live', label: t.nav.liveProgress, icon: Activity },
        { href: '/findings', label: t.nav.findings, icon: SearchCheck },
        { href: '/reports', label: t.nav.reports, icon: FileSpreadsheet },
        { href: '/compare', label: t.nav.compare, icon: GitCompare },
        { href: '/schedules', label: t.nav.schedules, icon: CalendarClock },
        { href: '/history', label: t.nav.history, icon: History }
      ]
    },
    {
      label: '3 · Espace & Sécurité',
      items: [
        {
          href: '/notifications',
          label: t.nav.notifications,
          icon: Bell,
          badge: unreadNotifications > 0 ? unreadNotifications : undefined
        },
        { href: '/integrations', label: t.nav.integrations, icon: Blocks },
        { href: '/settings/team', label: t.nav.teamSettings, icon: Users },
        { href: '/billing', label: t.nav.usageBilling, icon: CreditCard },
        { href: '/settings/account', label: t.nav.accountSettings, icon: UserCog },
        { href: '/help', label: t.nav.help, icon: HelpCircle },
        ...(user.isPlatformAdmin
          ? [{ href: '/admin', label: t.nav.adminConsole, icon: ShieldAlert }]
          : [])
      ]
    }
  ];

  const renderSidebarLinks = (onNavigate?: () => void) => (
    <div className="space-y-5">
      <div className="px-1">
        <Link
          href="/audits/new"
          onClick={onNavigate}
          className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-cyan-600 hover:from-brand-500 hover:to-cyan-500 text-white text-xs font-extrabold shadow-md shadow-brand-600/20 flex items-center justify-center gap-2 transition"
        >
          <PlayCircle className="w-4 h-4 shrink-0" />
          <span>{t.nav.newAudit}</span>
        </Link>
      </div>
      {navGroups.map((group) => (
        <div key={group.label}>
          <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {group.label}
          </div>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2 min-h-[40px] rounded-lg text-sm font-medium transition ${
                    active
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {'badge' in item && item.badge ? (
                    <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-rose-500 text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#060a13] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0c1322] z-30">
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <VeliFactsLogo size="sm" showBadge={false} />
            <div className="leading-tight pl-0.5">
              <div className="text-[11px] text-slate-400 truncate max-w-[145px]">
                {tenant?.name} · {tenant?.planTier?.toUpperCase()}
              </div>
            </div>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">{renderSidebarLinks()}</div>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
          <div className="text-xs text-slate-500 dark:text-slate-400 px-2 truncate">
            {user.fullName} ({tenant?.role})
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.push('/');
            }}
            className="w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 transition"
          >
            <LogOut className="w-4 h-4" />
            {t.nav.signOut}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0c1322] h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <VeliFactsLogo size="sm" />
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setDrawerOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              {renderSidebarLinks(() => setDrawerOpen(false))}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-[#060a13]/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              data-testid="app-mobile-drawer-btn"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-bold text-base sm:text-lg truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 text-xs">
              {(['en', 'fr', 'de'] as SupportedLocale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  data-testid={`shell-lang-${loc}`}
                  onClick={() => setLocale(loc)}
                  className={`min-h-[32px] px-2 rounded font-bold uppercase transition ${
                    locale === loc
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label="Switch theme"
              data-testid="shell-theme-toggle"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="min-w-[38px] min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-center"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {(subtitle || actions) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {subtitle && (
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">{subtitle}</p>
              )}
              {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
          )}

          {children}
        </main>

        <footer className="px-4 sm:px-8 py-4 border-t border-slate-200 dark:border-slate-800/70 text-xs text-slate-500 dark:text-slate-400">
          {t.brand.disclaimer}
        </footer>
      </div>
    </div>
  );
}
