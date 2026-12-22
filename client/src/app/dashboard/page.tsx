'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ArrowsClockwise, Books } from '@phosphor-icons/react';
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
  totalBooks?: number;
  availableCopies?: number;
  activeMembers?: number;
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
          <Link href="/login" className="body-4 underline">
            Sign in with your library card
          </Link>{' '}
          to view due dates, renew items, and check fines.
        </Alert>
      </div>
    );
  }

  const activeLoans = loansData?.active ?? [];
  const historyLoans = loansData?.history ?? [];

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <p className="data-mono caption-3 uppercase text-txt-accent">
            {user.memberProfile?.memberNo ?? user.role}
          </p>
          <h1 className="mt-1 heading-3 text-txt-primary">
            {isStaff ? 'Operations & My Loans' : 'My Loans & Due Dates'}
          </h1>
        </div>
        {isStaff && (
          <Link
            href="/desk"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line-action-primary bg-action-primary px-3 py-2 button-md text-txt-on-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-primary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
          >
            Open Circulation Desk
            <ArrowRight className="h-4 w-4" weight="regular" aria-hidden="true" />
          </Link>
        )}
      </div>

      <div className="divider-h" />

      {/* Staff live operational strip */}
      {isStaff && stats && (
        <section aria-label="Live library counts" className="mt-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Loans today', value: stats.loansToday ?? 0 },
              { label: 'Open loans', value: stats.openLoans ?? 0 },
              {
                label: 'Overdue now',
                value: stats.overdueLoans ?? 0,
                warn: (stats.overdueLoans ?? 0) > 0,
              },
              { label: 'Holds waiting', value: stats.reservationsWaiting ?? 0 },
              { label: 'Ready for pickup', value: stats.reservationsReady ?? 0 },
              { label: 'Unpaid fines', value: `$${(stats.unpaidFinesTotal ?? 0).toFixed(2)}` },
            ].map((item) => (
              <div key={item.label} className="surface-card p-4">
                <p className="caption-4 text-txt-tertiary">{item.label}</p>
                <p
                  className={`mt-2 data-mono heading-6 ${
                    item.warn ? 'text-txt-error' : 'text-txt-primary'
                  }`}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Due dates first asymmetric layout */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <section aria-label="Current loans" className="space-y-4 lg:col-span-8">
          <h2 className="heading-6 text-txt-primary">Checked out ({activeLoans.length})</h2>

          {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

          {loansLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading active loans">
              <SkeletonBlock className="h-28 w-full rounded-2xl" />
              <SkeletonBlock className="h-28 w-full rounded-2xl" />
            </div>
          ) : loansError ? (
            <Alert tone="error">Could not load your current loans. Refresh the page to retry.</Alert>
          ) : activeLoans.length === 0 ? (
            <div className="surface-card flex flex-col items-start gap-3 p-8">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface-secondary text-ico-subtle">
                <Books className="h-5 w-5" weight="regular" aria-hidden="true" />
              </span>
              <p className="title-3 text-txt-primary">No active loans</p>
              <p className="body-6 text-txt-secondary">
                You have no items checked out right now. Search the catalog to find your next read.
              </p>
              <Link
                href="/catalog"
                className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line-secondary bg-action-tertiary px-3 py-2 button-sm text-txt-primary hover:bg-action-tertiary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              >
                Browse the catalog
                <ArrowRight className="h-4 w-4" weight="regular" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="surface-card overflow-hidden p-2">
              {activeLoans.map((loan, idx) => {
                const dueInfo = formatDueMicrocopy(loan.dueAt, loan.renewalsRemaining);
                return (
                  <React.Fragment key={loan.id}>
                    {idx > 0 && <div className="divider-h my-1" />}
                    <div className="flex flex-col gap-4 rounded-lg p-3 sm:flex-row sm:items-center sm:justify-between">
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
                            <span className="data-mono caption-5 text-txt-tertiary">
                              {loan.copy.barcode}
                            </span>
                          </div>
                          <Link
                            href={`/books/${loan.book.id}`}
                            className="mt-2 block title-2 text-txt-primary transition-colors duration-300 ease-curve hover:text-txt-info hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                          >
                            {loan.book.title}
                          </Link>
                          <p className="mt-1 body-6 text-txt-secondary">{dueInfo.text}</p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        <Button
                          variant="tertiary"
                          size="sm"
                          disabled={loan.renewalsRemaining <= 0 || dueInfo.tone === 'overdue'}
                          isLoading={renewingId === loan.id}
                          onClick={() => handleRenew(loan.id)}
                        >
                          <ArrowsClockwise className="h-4 w-4" weight="regular" aria-hidden="true" />
                          Renew
                        </Button>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Borrowing history */}
          <div className="space-y-3 pt-6">
            <h2 className="heading-6 text-txt-primary">
              Borrowing history ({historyLoans.length})
            </h2>
            {historyLoans.length === 0 ? (
              <div className="surface-card p-6 body-6 text-txt-tertiary">
                No returned loans recorded yet.
              </div>
            ) : (
              <div className="surface-card overflow-x-auto">
                <table className="data-table w-full border-collapse text-left body-6">
                  <thead>
                    <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
                      <th className="px-4 py-3">Title</th>
                      <th className="px-4 py-3">Borrowed</th>
                      <th className="px-4 py-3">Returned</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyLoans.slice(0, 15).map((item) => (
                      <tr
                        key={item.id}
                        className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
                      >
                        <td className="px-4 py-3 body-5 text-txt-primary">
                          <Link
                            href={`/books/${item.book.id}`}
                            className="hover:text-txt-info hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                          >
                            {item.book.title}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-txt-secondary">
                          {new Date(item.issuedAt).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-3 text-txt-secondary">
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
          </div>
        </section>

        {/* Side account summary rail */}
        <aside className="lg:col-span-4">
          <div className="surface-card p-6">
            <h2 className="heading-6 text-txt-primary">Account summary</h2>
            <dl className="mt-4">
              <div className="flex items-center justify-between py-3 body-6">
                <dt className="text-txt-secondary">Active loans</dt>
                <dd className="data-mono body-4 text-txt-primary">{activeLoans.length}</dd>
              </div>
              <div className="divider-h" />
              <div className="flex items-center justify-between py-3 body-6">
                <dt className="text-txt-secondary">Active holds</dt>
                <dd className="data-mono body-4 text-txt-primary">
                  {stats?.activeReservations ?? 0}
                </dd>
              </div>
              <div className="divider-h" />
              <div className="flex items-center justify-between py-3 body-6">
                <dt className="text-txt-secondary">Unpaid fines</dt>
                <dd
                  className={`data-mono body-4 ${
                    (stats?.unpaidFinesTotal ?? 0) > 0 ? 'text-txt-error' : 'text-txt-primary'
                  }`}
                >
                  ${(stats?.unpaidFinesTotal ?? 0).toFixed(2)}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/reservations"
                className="inline-flex min-h-[44px] items-center justify-between rounded-lg border border-line-secondary bg-action-tertiary px-3 py-2 button-sm text-txt-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-tertiary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              >
                <span>View reservations</span>
                <ArrowRight className="h-4 w-4" weight="regular" aria-hidden="true" />
              </Link>
              <Link
                href="/fines"
                className="inline-flex min-h-[44px] items-center justify-between rounded-lg border border-line-secondary bg-action-tertiary px-3 py-2 button-sm text-txt-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-tertiary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              >
                <span>View fines</span>
                <ArrowRight className="h-4 w-4" weight="regular" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
