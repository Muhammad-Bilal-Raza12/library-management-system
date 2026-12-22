'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ArrowsClockwise } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StatusChip } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { BookCover } from '@/components/ui/BookCover';
import { PageHeaderSkeleton, SkeletonBlock } from '@/components/ui/Skeleton';

interface LoanItem {
  id: string;
  issuedAt: string;
  dueAt: string;
  returnedAt: string | null;
  renewCount: number;
  maxRenewals: number;
  renewalsRemaining: number;
  copy: { id: string; barcode: string; shelfLocation: string };
  book: { id: string; title: string; isbn: string; coverUrl: string | null; authors: string[] };
  fines: Array<{ id: string; amount: number; status: string; reason: string }>;
}

interface DashboardStats {
  role: string;
  activeLoans?: number;
  overdueLoans?: number;
  activeReservations?: number;
  unpaidFinesTotal?: number;
  loansToday?: number;
  openLoans?: number;
  reservationsWaiting?: number;
  reservationsReady?: number;
}

function formatDueMicrocopy(dueAtStr: string, renewalsRemaining: number) {
  const due = new Date(dueAtStr);
  const now = new Date();
  const formatted = due.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const renewalText =
    renewalsRemaining === 0
      ? 'No renewals left.'
      : `${renewalsRemaining} ${renewalsRemaining === 1 ? 'renewal' : 'renewals'} left.`;

  if (due.getTime() < now.getTime()) {
    const daysLate = Math.ceil((now.getTime() - due.getTime()) / 86400000);
    return {
      tone: 'overdue' as const,
      chip: `Overdue ${daysLate}d`,
      text: `Was due ${formatted}. Return to the circulation desk.`,
    };
  }

  const daysLeft = Math.ceil((due.getTime() - now.getTime()) / 86400000);
  if (daysLeft <= 2) {
    return {
      tone: 'dueSoon' as const,
      chip: daysLeft <= 1 ? 'Due tomorrow' : `Due in ${daysLeft} days`,
      text: `Due ${formatted}. ${renewalText}`,
    };
  }

  return {
    tone: 'available' as const,
    chip: 'On loan',
    text: `Due ${formatted}. ${renewalText}`,
  };
}

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const isStaff = user?.role === 'librarian' || user?.role === 'admin';

  const { data: stats } = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: async () => (await apiRequest<DashboardStats>('/reports/dashboard')).data,
    enabled: Boolean(user),
  });

  const {
    data: loansData,
    isLoading: loansLoading,
    isError: loansError,
  } = useQuery({
    queryKey: ['me', 'loans'],
    queryFn: async () =>
      (await apiRequest<{ active: LoanItem[]; history: LoanItem[] }>('/me/loans')).data,
    enabled: Boolean(user),
  });

  const handleRenew = async (loanId: string) => {
    setFeedback(null);
    setRenewingId(loanId);
    try {
      const res = await apiRequest<{ dueAt: string; renewalsRemaining: number }>(
        `/loans/${loanId}/renew`,
        { method: 'POST' },
      );
      const nextDue = new Date(res.data.dueAt).toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
      setFeedback({
        tone: 'success',
        text: `Loan renewed. New due date is ${nextDue}. ${res.data.renewalsRemaining} ${res.data.renewalsRemaining === 1 ? 'renewal' : 'renewals'} left.`,
      });
      queryClient.invalidateQueries({ queryKey: ['me', 'loans'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to renew this loan.',
      });
    } finally {
      setRenewingId(null);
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
        <Alert tone="info" title="Sign in to view your loans">
          <Link href="/login" className="font-semibold underline">
            Sign in with your library card
          </Link>{' '}
          to view due dates, renew items, and check fines.
        </Alert>
      </div>
    );
  }

  const activeLoans = (loansData?.active ?? []).slice().sort(
    (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
  );
  const historyLoans = loansData?.history ?? [];
  const unpaidTotal = stats?.unpaidFinesTotal ?? 0;

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      {/* Page header with top right action */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            My loans
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {user.memberProfile?.memberNo
              ? `Library card ${user.memberProfile.memberNo}`
              : user.name}
          </p>
        </div>

        <Link
          href={isStaff ? '/desk' : '/catalog'}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover"
        >
          {isStaff ? 'Open circulation desk' : 'Browse catalog'}
          <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
        </Link>
      </div>

      {/* Due dates and fines first summary strip */}
      <section
        aria-label="Due dates and fines"
        className="mt-6 flex flex-wrap items-stretch gap-x-10 gap-y-4 border-b border-line pb-6"
      >
        <div>
          <p className="text-sm text-ink-muted">Next due</p>
          <p className="mt-0.5 font-display text-2xl font-bold text-ink">
            {activeLoans.length > 0
              ? new Date(activeLoans[0].dueAt).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                })
              : 'None'}
          </p>
        </div>

        <div>
          <p className="text-sm text-ink-muted">Unpaid fines</p>
          <p
            className={`mt-0.5 font-display text-2xl font-bold num-tabular ${
              unpaidTotal > 0 ? 'text-danger' : 'text-ink'
            }`}
          >
            ${unpaidTotal.toFixed(2)}
          </p>
        </div>

        <div>
          <p className="text-sm text-ink-muted">Checked out</p>
          <p className="mt-0.5 font-display text-2xl font-bold text-ink num-tabular">
            {activeLoans.length}
          </p>
        </div>

        <div>
          <p className="text-sm text-ink-muted">Active holds</p>
          <p className="mt-0.5 font-display text-2xl font-bold text-ink num-tabular">
            {stats?.activeReservations ?? 0}
          </p>
        </div>

        <div className="flex items-end gap-4 sm:ml-auto">
          <Link
            href="/fines"
            className="text-sm font-semibold text-primary hover:underline dark:text-accent"
          >
            View fines
          </Link>
          <Link
            href="/reservations"
            className="text-sm font-semibold text-primary hover:underline dark:text-accent"
          >
            View reservations
          </Link>
        </div>
      </section>

      {/* Active loans sorted by soonest due date */}
      <section aria-label="Current loans" className="mt-8 space-y-4">
        <h2 className="font-display text-2xl font-bold text-ink">
          Due soon and checked out ({activeLoans.length})
        </h2>

        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {loansLoading ? (
          <div className="space-y-4" aria-busy="true">
            <SkeletonBlock className="h-28 w-full" />
            <SkeletonBlock className="h-28 w-full" />
          </div>
        ) : loansError ? (
          <Alert tone="error">Could not load your current loans. Refresh to retry.</Alert>
        ) : activeLoans.length === 0 ? (
          <div className="border-y border-line py-8">
            <p className="text-base text-ink-muted">You have no items checked out right now.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line border-t border-b border-line">
            {activeLoans.map((loan) => {
              const dueInfo = formatDueMicrocopy(loan.dueAt, loan.renewalsRemaining);
              return (
                <li
                  key={loan.id}
                  className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-4">
                    <BookCover
                      title={loan.book.title}
                      authors={loan.book.authors}
                      coverUrl={loan.book.coverUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusChip tone={dueInfo.tone} label={dueInfo.chip} />
                        <span className="text-xs text-ink-muted num-tabular">
                          {loan.copy.barcode}
                        </span>
                      </div>
                      <Link
                        href={`/books/${loan.book.id}`}
                        className="mt-1.5 block font-display text-xl font-bold text-ink hover:text-primary hover:underline dark:hover:text-accent"
                      >
                        {loan.book.title}
                      </Link>
                      <p className="mt-0.5 text-sm text-ink-muted">{dueInfo.text}</p>
                    </div>
                  </div>

                  <div className="shrink-0 sm:pl-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={loan.renewalsRemaining <= 0 || dueInfo.tone === 'overdue'}
                      isLoading={renewingId === loan.id}
                      onClick={() => handleRenew(loan.id)}
                    >
                      <ArrowsClockwise className="h-4 w-4" weight="regular" aria-hidden="true" />
                      Renew
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Borrowing history */}
      <section aria-label="Borrowing history" className="mt-12 space-y-3">
        <h2 className="font-display text-2xl font-bold text-ink">
          Borrowing history ({historyLoans.length})
        </h2>
        {historyLoans.length === 0 ? (
          <p className="text-sm text-ink-muted">No returned loans recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full border-collapse text-left text-sm">
              <thead>
                <tr className="font-semibold text-ink-muted">
                  <th className="py-3 pr-4">Title</th>
                  <th className="py-3 pr-4">Borrowed</th>
                  <th className="py-3">Returned</th>
                </tr>
              </thead>
              <tbody>
                {historyLoans.slice(0, 15).map((item) => (
                  <tr key={item.id} className="hover:bg-surface">
                    <td className="py-3 pr-4 font-semibold text-ink">
                      <Link href={`/books/${item.book.id}`} className="hover:underline">
                        {item.book.title}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-ink-muted">
                      {new Date(item.issuedAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3 text-ink-muted">
                      {item.returnedAt
                        ? new Date(item.returnedAt).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
