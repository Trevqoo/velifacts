'use client';

import React, { useState } from 'react';
import { AppShell } from '../../../components/AppShell';
import { usePlatform } from '../../../context/PlatformContext';
import { apiRequest } from '../../../lib/api';

export default function AccountSettingsPage() {
  const { user, t, refreshAuth } = usePlatform();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [otpauthUri, setOtpauthUri] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify({ fullName })
    });
    await refreshAuth();
    setStatusMsg('Profile updated.');
  };

  const handleStartMfa = async () => {
    const res = await apiRequest('/auth/mfa/setup', { method: 'POST' });
    setMfaSecret(res.secret);
    setOtpauthUri(res.otpauthUri);
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ totpCode })
    });
    setMfaSecret(null);
    setTotpCode('');
    await refreshAuth();
    setStatusMsg('RFC 6238 TOTP Multi-Factor Authentication enabled.');
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify({ password: disablePassword })
    });
    setDisablePassword('');
    await refreshAuth();
    setStatusMsg('MFA disabled.');
  };

  return (
    <AppShell title={t.nav.accountSettings} subtitle="Manage personal identity and RFC 6238 Authenticator MFA.">
      <div className="max-w-2xl space-y-6">
        {statusMsg && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs">
            {statusMsg}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="aua-card p-6 space-y-4">
          <h2 className="font-bold text-sm">Profile Details</h2>
          <div>
            <label htmlFor="accName" className="block text-xs font-semibold mb-1">
              {t.auth.fullName}
            </label>
            <input
              id="accName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <button type="submit" className="min-h-[40px] px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold">
            {t.common.save}
          </button>
        </form>

        <div className="aua-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm">Multi-Factor Authentication (TOTP)</h2>
            <span className="text-xs font-bold uppercase text-emerald-500">
              {user?.mfaEnabled ? 'ENABLED' : 'DISABLED'}
            </span>
          </div>

          {!user?.mfaEnabled ? (
            !mfaSecret ? (
              <button
                type="button"
                onClick={handleStartMfa}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold"
              >
                Configure Authenticator App (TOTP)
              </button>
            ) : (
              <form onSubmit={handleEnableMfa} className="space-y-3">
                <div className="p-3 rounded-lg bg-slate-950 text-slate-200 text-xs font-mono break-all space-y-1">
                  <div>Secret Key: {mfaSecret}</div>
                  <div className="text-[11px] text-slate-400">{otpauthUri}</div>
                </div>
                <input
                  type="text"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="Enter 6-digit TOTP code"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
                <button type="submit" className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                  Verify & Activate MFA
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleDisableMfa} className="space-y-3">
              <input
                type="password"
                required
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                placeholder="Confirm password to disable MFA"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <button type="submit" className="min-h-[40px] px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                Disable MFA
              </button>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}
