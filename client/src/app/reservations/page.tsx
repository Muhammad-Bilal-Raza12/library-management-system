'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BookmarkSimple, XCircle } from '@phosphor-icons/react';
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
    const id = cancelTarget.id;
    setFeedback(null);
    setBusyId(id);
    try {
      await apiRequest(`/reservations/${id}`, { method: 'DELETE' });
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
          <Link href="/login" className="body-4 underline">
            Sign in
          </Link>{' '}
          to view or manage your reservations.
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h1 className="heading-3 text-txt-primary">Reservations &amp; Holds</h1>
          <p className="mt-1 body-6 text-txt-secondary">
            Holds are filled first come, first served. Ready copies are held at the desk for 3 days.
          </p>
        </div>

        {isStaff && (
          <div className="inline-flex rounded-xl border border-line-primary bg-surface-primary p-1">
            <button
              type="button"
              onClick={() => setShowAll(false)}
              className={`min-h-[44px] rounded-lg px-3 py-2 button-sm transition-[background-color,color] duration-300 ease-curve focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${
                !showAll
                  ? 'bg-action-primary text-txt-on-primary'
                  : 'text-txt-secondary hover:bg-surface-secondary hover:text-txt-primary'
              }`}
            >
              My holds
            </button>
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className={`min-h-[44px] rounded-lg px-3 py-2 button-sm transition-[background-color,color] duration-300 ease-curve focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${
                showAll
                  ? 'bg-action-primary text-txt-on-primary'
                  : 'text-txt-secondary hover:bg-surface-secondary hover:text-txt-primary'
              }`}
            >
              All library holds
            </button>
          </div>
        )}
      </div>

      <div className="divider-h" />

      <div className="mt-6 space-y-4">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {cancelTarget && (
          <ConfirmBar
            tone="warning"
            title={`Cancel hold for ${cancelTarget.book.title}`}
            description="If a copy is currently held at the desk, it will pass to the next patron in the queue."
            confirmLabel="Confirm cancellation"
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
          <div className="surface-card flex flex-col items-start gap-3 p-8">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface-secondary text-ico-subtle">
              <BookmarkSimple className="h-5 w-5" weight="regular" aria-hidden="true" />
            </span>
            <p className="title-3 text-txt-primary">No reservations found</p>
            <p className="body-6 text-txt-secondary">
              When all copies of a book are checked out, place a hold from its catalog page to join
              the queue.
            </p>
            <Link
              href="/catalog"
              className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line-secondary bg-action-tertiary px-3 py-2 button-sm text-txt-primary hover:bg-action-tertiary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
            >
              Browse catalog
              <ArrowRight className="h-4 w-4" weight="regular" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="surface-card overflow-x-auto">
            <table className="data-table w-full border-collapse text-left body-6">
              <thead>
                <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
                  <th className="px-4 py-3">Title</th>
                  {showAll && <th className="px-4 py-3">Member</th>}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Queue and pickup window</th>
                  <th className="px-4 py-3 text-right">Action</th>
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
                    <tr
                      key={r.id}
                      className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/books/${r.book.id}`}
                          className="title-3 text-txt-primary hover:text-txt-info hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                        >
                          {r.book.title}
                        </Link>
                        <p className="caption-5 text-txt-tertiary">{r.book.authors.join(', ')}</p>
                      </td>
                      {showAll && (
                        <td className="px-4 py-3 text-txt-secondary">
                          <p className="body-5 text-txt-primary">{r.user.name}</p>
                          <p className="data-mono caption-5 text-txt-tertiary">
                            {r.user.memberProfile?.memberNo ?? ''}
                          </p>
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <StatusChip tone={st.tone} label={st.label} />
                      </td>
                      <td className="px-4 py-3 text-txt-secondary">
                        {r.status === 'ready' && r.expiresAt ? (
                          <span className="body-5 text-txt-success">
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
                            variant="tertiary"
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
