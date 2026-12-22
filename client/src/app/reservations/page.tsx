'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { XCircle } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StatusChip, StatusTone } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ConfirmBar } from '@/components/ui/ConfirmBar';
import { PageHeaderSkeleton, TableSkeleton } from '@/components/ui/Skeleton';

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
  const [cancelTarget, setCancelTarget] = useState<ReservationItem | null>(null);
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

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return;
    setFeedback(null);
    setBusyId(cancelTarget.id);
    try {
      await apiRequest(`/reservations/${cancelTarget.id}`, { method: 'DELETE' });
      setFeedback({ tone: 'success', text: 'Reservation cancelled.' });
      setCancelTarget(null);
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
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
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
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Reservations
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Ready copies are held at the circulation desk for 3 days.
          </p>
        </div>

        {isStaff && (
          <div className="flex gap-1 border-b border-line">
            <button
              type="button"
              onClick={() => setShowAll(false)}
              className={`min-h-[40px] border-b-2 px-3 text-sm font-semibold transition-colors ${
                !showAll
                  ? 'border-primary text-ink dark:border-accent'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              My holds
            </button>
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className={`min-h-[40px] border-b-2 px-3 text-sm font-semibold transition-colors ${
                showAll
                  ? 'border-primary text-ink dark:border-accent'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              All holds
            </button>
          </div>
        )}
      </div>

      <div className="mt-6 space-y-5">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {cancelTarget && (
          <ConfirmBar
            tone="error"
            title={`Cancel hold for ${cancelTarget.book.title}`}
            description="If a copy is held at the desk, it passes to the next member in the queue."
            confirmLabel="Confirm cancel"
            isLoading={busyId === cancelTarget.id}
            onConfirm={handleCancelConfirm}
            onCancel={() => setCancelTarget(null)}
          />
        )}

        {isLoading ? (
          <TableSkeleton rows={4} columns={showAll ? 5 : 4} />
        ) : isError ? (
          <Alert tone="error">Could not load reservations. Please try again.</Alert>
        ) : items.length === 0 ? (
          <div className="border-y border-line py-10">
            <p className="text-base text-ink-muted">No reservations found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full border-collapse text-left text-sm">
              <thead>
                <tr className="font-semibold text-ink-muted">
                  <th className="py-3 pr-4">Title</th>
                  {showAll && <th className="py-3 pr-4">Member</th>}
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Queue and pickup</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => {
                  const st = statusMap[r.status] ?? {
                    label: r.status,
                    tone: 'neutral' as StatusTone,
                  };
                  const canCancel = r.status === 'waiting' || r.status === 'ready';
                  return (
                    <tr key={r.id} className="hover:bg-surface">
                      <td className="py-3.5 pr-4">
                        <Link
                          href={`/books/${r.book.id}`}
                          className="font-display text-base font-bold text-ink hover:underline"
                        >
                          {r.book.title}
                        </Link>
                        <p className="text-xs text-ink-muted">{r.book.authors.join(', ')}</p>
                      </td>
                      {showAll && (
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-ink">{r.user.name}</p>
                          <p className="text-xs text-ink-muted num-tabular">
                            {r.user.memberProfile?.memberNo ?? ''}
                          </p>
                        </td>
                      )}
                      <td className="py-3.5 pr-4">
                        <StatusChip tone={st.tone} label={st.label} />
                      </td>
                      <td className="py-3.5 pr-4 text-ink-muted">
                        {r.status === 'ready' && r.expiresAt ? (
                          <span className="font-semibold text-ok">
                            Hold until{' '}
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
                            `${r.peopleAhead} ${r.peopleAhead === 1 ? 'person' : 'people'} ahead`
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 text-right">
                        {canCancel && (
                          <Button
                            variant="outline"
                            size="sm"
                            isLoading={busyId === r.id}
                            onClick={() => setCancelTarget(r)}
                          >
                            <XCircle className="h-4 w-4" weight="regular" aria-hidden="true" />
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
