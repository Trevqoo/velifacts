'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { usePlatform } from '../../context/PlatformContext';
import { apiRequest } from '../../lib/api';

export default function NotificationsPage() {
  const { t, refreshAuth } = usePlatform();
  const [items, setItems] = useState<any[]>([]);

  const load = () => {
    apiRequest('/notifications')
      .then((res) => setItems(res.notifications || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    await refreshAuth();
    load();
  };

  return (
    <AppShell
      title={t.nav.notifications}
      subtitle="Real in-app alerts and verifiable localized email delivery ledger."
    >
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="aua-card p-8 text-center text-xs text-slate-500">No notifications yet.</div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className="aua-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded uppercase font-mono bg-brand-500/15 text-brand-500">
                    {n.channel}
                  </span>
                  <span className="text-slate-400 font-mono">{n.delivery_status}</span>
                  <span className="text-slate-400 uppercase">{n.locale}</span>
                </div>
                <div className="font-bold text-sm">{n.subject}</div>
                <p className="text-xs text-slate-500 whitespace-pre-line">{n.body_text}</p>
              </div>
              {!n.is_read && n.channel === 'in_app' && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold shrink-0"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}
