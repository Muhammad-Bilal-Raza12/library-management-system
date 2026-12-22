'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Bell, Checks } from '@phosphor-icons/react';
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
  const containerRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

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
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-transparent text-ico-secondary transition-[background-color,color,border-color,transform] duration-300 ease-curve hover:border-line-primary hover:bg-surface-secondary hover:text-ico-default active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
      >
        <Bell className="h-5 w-5" weight="regular" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-surface-accent px-1 font-mono caption-3 text-txt-on-primary">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Recent notifications"
          className="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-line-primary bg-surface-primary shadow-raised"
        >
          <div className="flex items-center justify-between px-4 py-3">
            <span className="title-4 text-txt-primary">Notices</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 caption-3 text-txt-info transition-colors duration-300 ease-curve hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              >
                <Checks className="h-4 w-4" weight="regular" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>
          <div className="divider-h" />
          <div className="max-h-80 overflow-y-auto p-2">
            {items.length === 0 ? (
              <div className="rounded-lg bg-surface-secondary p-4 text-center">
                <p className="body-6 text-txt-secondary">No library notices yet.</p>
                <p className="mt-1 caption-5 text-txt-tertiary">
                  Due reminders and ready holds will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-lg p-3 body-6 transition-colors duration-300 ease-curve ${
                      item.read ? 'bg-surface-primary' : 'bg-surface-secondary'
                    }`}
                  >
                    <p className="text-txt-primary">{item.message}</p>
                    <div className="mt-2 flex items-center justify-between caption-5 text-txt-tertiary">
                      <span className="data-mono">
                        {new Date(item.sentAt).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                      {!item.read && (
                        <button
                          type="button"
                          onClick={() => markRead(item.id)}
                          className="caption-3 text-txt-info hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
