'use client';

import React, { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';

interface NotificationItem {
  id: string;
  type: string;
  message: string;
  read: boolean;
  sentAt: string;
}

export function NotificationMenu() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await apiRequest<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications',
      );
      return res.data;
    },
    refetchInterval: 60_000,
  });

  const unreadCount = data?.unreadCount ?? 0;
  const items = data?.items ?? [];

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'POST' });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-transparent text-ink-secondary hover:bg-bg-subtle hover:text-ink-primary"
      >
        <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-pill bg-brand-accent px-1 font-mono text-[10px] font-semibold text-ink-inverse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Recent notifications"
          className="absolute right-0 mt-2 w-80 max-w-[92vw] rounded-md border border-border-default bg-bg-surface shadow-raised"
        >
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <span className="text-sm font-semibold text-ink-primary">Notices</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-primary hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-border-subtle">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-ink-muted">No library notices yet.</p>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className={`px-4 py-3 text-sm ${item.read ? 'bg-bg-surface' : 'bg-bg-subtle'}`}
                >
                  <p className="text-ink-primary">{item.message}</p>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-ink-muted">
                    <span>
                      {new Date(item.sentAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => markRead(item.id)}
                        className="font-medium text-brand-primary hover:underline"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
