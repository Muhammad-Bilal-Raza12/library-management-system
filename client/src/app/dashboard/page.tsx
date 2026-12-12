'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StatusChip } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { BookCover } from '@/components/ui/BookCover';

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
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <p className="text-sm text-ink-muted">Loading your library account...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <Alert tone="info" title="Sign in to view your loans">
          <Link href="/login" className="font-semibold underline">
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
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-brand-accent">
            {user.memberProfile?.memberNo ?? user.role}
          </p>
          <h1 className="mt-1 font-serif text-xl font-semibold text-ink-primary">
            {isStaff ? 'Operations & My Loans' : 'My Loans & Due Dates'}
          </h1>
        </div>
        {isStaff && (
          <Link
            href="/desk"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-brand-primary px-4 text-sm font-medium text-ink-inverse hover:bg-brand-primaryHover"
          >
            Open Circulation Desk
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}
      </div>

      {/* Staff live operational strip */}
      {isStaff && stats && (
        <section aria-label="Live library counts" className="mt-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Loans today', value: stats.loansToday ?? 0 },
              { label: 'Open loans', value: stats.openLoans ?? 0 },
              { label: 'Overdue now', value: stats.overdueLoans ?? 0, warn: (stats.overdueLoans ?? 0) > 0 },
              { label: 'Holds waiting', value: stats.reservationsWaiting ?? 0 },
              { label: 'Ready for pickup', value: stats.reservationsReady ?? 0 },
              { label: 'Unpaid fines', value: `$${(stats.unpaidFinesTotal ?? 0).toFixed(2)}` },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-md border border-border-subtle bg-bg-surface p-4"
              >
                <p className="text-xs font-medium text-ink-muted">{item.label}</p>
                <p
                  className={`mt-1 font-mono text-xl font-semibold ${
                    item.warn ? 'text-status-overdue-fg' : 'text-ink-primary'
                  }`}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Member due-dates-first asymmetric layout */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <section aria-label="Current loans" className="space-y-4 lg:col-span-8">
          <h2 className="font-serif text-lg font-semibold text-ink-primary">
            Checked Out ({activeLoans.length})
          </h2>

          {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

          {loansLoading ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-28 rounded-md border border-border-subtle bg-bg-surface" />
              <div className="h-28 rounded-md border border-border-subtle bg-bg-surface" />
            </div>
          ) : loansError ? (
            <Alert tone="error">Could not load your current loans. Please refresh the page.</Alert>
          ) : activeLoans.length === 0 ? (
            <div className="rounded-md border border-border-subtle bg-bg-surface p-6">
              <p className="text-sm text-ink-secondary">
                You have no items checked out right now.
              </p>
              <Link
                href="/catalog"
                className="mt-3 inline-flex min-h-[44px] items-center text-sm font-medium text-brand-primary underline"
              >
                Browse the catalog
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-bg-surface">
              {activeLoans.map((loan) => {
                const dueInfo = formatDueMicrocopy(loan.dueAt, loan.renewalsRemaining);
                return (
                  <div
                    key={loan.id}
                    className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-4">
                      <BookCover
                        title={loan.book.title}
                        authors={loan.book.authors}
                        coverUrl={loan.book.coverUrl}
                        size="sm"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusChip tone={dueInfo.tone} label={dueInfo.chip} />
                          <span className="font-mono text-xs text-ink-muted">
                            {loan.copy.barcode}
                          </span>
                        </div>
                        <Link
                          href={`/books/${loan.book.id}`}
                          className="mt-1.5 block font-serif text-lg font-semibold text-ink-primary hover:text-brand-primary hover:underline"
                        >
                          {loan.book.title}
                        </Link>
                        <p className="mt-0.5 text-sm text-ink-primary">{dueInfo.text}</p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={loan.renewalsRemaining <= 0 || dueInfo.tone === 'overdue'}
                        isLoading={renewingId === loan.id}
                        onClick={() => handleRenew(loan.id)}
                      >
                        <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        Renew
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Borrowing history */}
          <div className="pt-6">
            <h2 className="font-serif text-lg font-semibold text-ink-primary">
              Borrowing History ({historyLoans.length})
            </h2>
            {historyLoans.length === 0 ? (
              <p className="mt-2 text-sm text-ink-muted">No returned loans recorded yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      <th className="px-4 py-2.5">Title</th>
                      <th className="px-4 py-2.5">Borrowed</th>
                      <th className="px-4 py-2.5">Returned</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {historyLoans.slice(0, 15).map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-2.5 font-medium text-ink-primary">
                          <Link href={`/books/${item.book.id}`} className="hover:underline">
                            {item.book.title}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 text-ink-secondary">
                          {new Date(item.issuedAt).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-2.5 text-ink-secondary">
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
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-md border border-border-subtle bg-bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-ink-primary">Account Summary</h2>
            <dl className="mt-4 divide-y divide-border-subtle text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-ink-secondary">Active loans</dt>
                <dd className="font-mono font-semibold text-ink-primary">{activeLoans.length}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-ink-secondary">Active holds</dt>
                <dd className="font-mono font-semibold text-ink-primary">
                  {stats?.activeReservations ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-ink-secondary">Unpaid fines</dt>
                <dd
                  className={`font-mono font-semibold ${
                    (stats?.unpaidFinesTotal ?? 0) > 0
                      ? 'text-status-overdue-fg'
                      : 'text-ink-primary'
                  }`}
                >
                  ${(stats?.unpaidFinesTotal ?? 0).toFixed(2)}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/reservations"
                className="inline-flex min-h-[44px] items-center justify-between rounded-md border border-border-default px-3.5 text-sm font-medium text-ink-primary hover:bg-bg-subtle"
              >
                <span>View reservations</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link
                href="/fines"
                className="inline-flex min-h-[44px] items-center justify-between rounded-md border border-border-default px-3.5 text-sm font-medium text-ink-primary hover:bg-bg-subtle"
              >
                <span>View fines</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
