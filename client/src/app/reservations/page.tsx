'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { XCircle } from 'lucide-react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StatusChip, StatusTone } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

interface ReservationItem {
  id: string;
  bookId: string;
  status: 'waiting' | 'ready' | 'fulfilled' | 'cancelled' | 'expired';
  createdAt: string;
  readyAt: string | null;
  expiresAt: string | null;
  queuePosition: number | null;
  peopleAhead: number;
  book: { id: string; title: string; isbn: string; authors: string[] };
  user: { id: string; name: string; memberProfile: { memberNo: string } | null };
}

const statusMap: Record<string, { label: string; tone: StatusTone }> = {
  ready: { label: 'Ready for pickup', tone: 'available' },
  waiting: { label: 'In queue', tone: 'dueSoon' },
  fulfilled: { label: 'Fulfilled', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'overdue' },
};

export default function ReservationsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const isStaff = user?.role === 'librarian' || user?.role === 'admin';
  const [showAll, setShowAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );
  const queryClient = useQueryClient();

  const { data: items = [], isLoading, isError } = useQuery({
    queryKey: ['reservations', showAll ? 'all' : 'mine'],
    queryFn: async () =>
      (await apiRequest<ReservationItem[]>(`/reservations${showAll ? '?all=true' : ''}`)).data,
    enabled: Boolean(user),
  });

  const handleCancel = async (id: string) => {
    if (!window.confirm('Cancel this reservation? If a copy is being held, it will pass to the next patron.')) {
      return;
    }
    setFeedback(null);
    setBusyId(id);
    try {
      await apiRequest(`/reservations/${id}`, { method: 'DELETE' });
      setFeedback({ tone: 'success', text: 'Reservation cancelled.' });
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to cancel reservation.',
      });
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <p className="text-sm text-ink-muted">Loading reservations...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <Alert tone="info">
          <Link href="/login" className="font-semibold underline">
            Sign in
          </Link>{' '}
          to view or manage your reservations.
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="font-serif text-xl font-semibold text-ink-primary">Reservations &amp; Holds</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Holds are filled first come, first served. Ready copies are held at the desk for 3 days.
          </p>
        </div>

        {isStaff && (
          <div className="inline-flex rounded-md border border-border-default bg-bg-surface p-1">
            <button
              type="button"
              onClick={() => setShowAll(false)}
              className={`min-h-[44px] rounded-sm px-3.5 text-sm font-medium ${
                !showAll ? 'bg-brand-primary text-ink-inverse' : 'text-ink-secondary'
              }`}
            >
              My holds
            </button>
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className={`min-h-[44px] rounded-sm px-3.5 text-sm font-medium ${
                showAll ? 'bg-brand-primary text-ink-inverse' : 'text-ink-secondary'
              }`}
            >
              All library holds
            </button>
          </div>
        )}
      </div>

      <div className="mt-6 space-y-4">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {isLoading ? (
          <p className="text-sm text-ink-muted">Loading hold queue...</p>
        ) : isError ? (
          <Alert tone="error">Could not load reservations. Please try again.</Alert>
        ) : items.length === 0 ? (
          <div className="rounded-md border border-border-subtle bg-bg-surface p-6">
            <p className="text-sm text-ink-secondary">No reservations found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <th className="px-4 py-3">Title</th>
                  {showAll && <th className="px-4 py-3">Member</th>}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Queue / Pickup Window</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {items.map((r) => {
                  const st = statusMap[r.status] ?? { label: r.status, tone: 'neutral' as StatusTone };
                  const canCancel = r.status === 'waiting' || r.status === 'ready';
                  return (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <Link
                          href={`/books/${r.book.id}`}
                          className="font-serif text-base font-semibold text-ink-primary hover:underline"
                        >
                          {r.book.title}
                        </Link>
                        <p className="text-xs text-ink-muted">{r.book.authors.join(', ')}</p>
                      </td>
                      {showAll && (
                        <td className="px-4 py-3 text-ink-secondary">
                          <p className="font-medium text-ink-primary">{r.user.name}</p>
                          <p className="font-mono text-xs">{r.user.memberProfile?.memberNo ?? ''}</p>
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <StatusChip tone={st.tone} label={st.label} />
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        {r.status === 'ready' && r.expiresAt ? (
                          <span className="font-medium text-status-available-fg">
                            Hold expires{' '}
                            {new Date(r.expiresAt).toLocaleDateString('en-GB', {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                        ) : r.status === 'waiting' ? (
                          r.peopleAhead === 0 ? (
                            'Next in queue'
                          ) : (
                            `${r.peopleAhead} ${r.peopleAhead === 1 ? 'person' : 'people'} ahead in queue`
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canCancel && (
                          <Button
                            variant="outline"
                            size="sm"
                            isLoading={busyId === r.id}
                            onClick={() => handleCancel(r.id)}
                          >
                            <XCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            Cancel
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
