'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { VeliFactsLogo } from '../../components/VeliFactsLogo';
import { PublicNavbar } from '../../components/PublicNavbar';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest, setStoredToken } from '../../lib/api';

function AuthFormContent() {
  const { locale, t, refreshAuth } = usePlatform();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaPrompt, setMfaPrompt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (searchParams.get('mode') === 'register') {
      setMode('register');
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'register') {
        const res = await apiRequest('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            fullName,
            organizationName: orgName || undefined,
            preferredLocale: locale
          })
        });
        setStoredToken(res.token);
        await refreshAuth();
        router.push('/onboarding');
      } else {
        const res = await apiRequest('/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            totpCode: totpCode || undefined
          })
        });
        setStoredToken(res.token);
        await refreshAuth();
        router.push('/dashboard');
      }
    } catch (err: any) {
      if (err?.payload?.mfaRequired) {
        setMfaPrompt(true);
      }
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md w-full mx-auto aua-card p-6 sm:p-8 space-y-6">
      <div className="text-center space-y-2">
        <div className="flex justify-center">
          <VeliFactsLogo size="lg" showWordmark={false} />
        </div>
        <h1 className="text-xl font-bold">
          {mode === 'login' ? t.auth.signInTitle : t.auth.registerTitle}
        </h1>
      </div>

      {error && (
        <div
          role="alert"
          data-testid="auth-error"
          className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'register' && (
          <>
            <div>
              <label htmlFor="fullName" className="block text-xs font-semibold mb-1">
                {t.auth.fullName}
              </label>
              <input
                id="fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label htmlFor="orgName" className="block text-xs font-semibold mb-1">
                {t.auth.orgName}
              </label>
              <input
                id="orgName"
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
          </>
        )}

        <div>
          <label htmlFor="email" className="block text-xs font-semibold mb-1">
            {t.auth.email}
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-semibold mb-1">
            {t.auth.password}
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
        </div>

        {mode === 'login' && mfaPrompt && (
          <div>
            <label htmlFor="totpCode" className="block text-xs font-semibold mb-1">
              {t.auth.totpCode}
            </label>
            <input
              id="totpCode"
              type="text"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="123456"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-brand-500 bg-transparent text-sm font-mono tracking-widest"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          data-testid="auth-submit-btn"
          className="w-full min-h-[44px] rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold text-sm transition"
        >
          {submitting
            ? '...'
            : mode === 'login'
              ? t.auth.submitSignIn
              : t.auth.submitRegister}
        </button>
      </form>

      <div className="text-center">
        <button
          type="button"
          data-testid="auth-mode-switch"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError(null);
          }}
          className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline min-h-[36px]"
        >
          {mode === 'login' ? t.auth.switchToRegister : t.auth.switchToSignIn}
        </button>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <div className="min-h-screen flex flex-col aua-grid-bg">
      <PublicNavbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Suspense fallback={<div className="text-sm">Loading...</div>}>
          <AuthFormContent />
        </Suspense>
      </main>
    </div>
  );
}
