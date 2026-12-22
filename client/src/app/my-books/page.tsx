'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUUpLeft,
  ArrowsClockwise,
  BookmarkSimple,
  BookOpen,
  XCircle,
} from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { BookCover } from '@/components/ui/BookCover';
import { StatusChip, StatusTone } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ConfirmBar } from '@/components/ui/ConfirmBar';
import { BorrowCandidate, BorrowConfirmModal } from '@/components/ui/BorrowConfirmModal';
import { PageHeaderSkeleton, SkeletonBlock } from '@/components/ui/Skeleton';

interface LoanItem {
  id: string;
  issuedAt: string;
  dueAt: string;
  returnedAt: string | null;
  renewCount: number;
  maxRenewals: number;
  renewalsRemaining: number;
  daysLeft: number;
  overdueDays: number;
  isDueSoon: boolean;
  isOverdue: boolean;
  estimatedFine: number;
  waitingQueueCount: number;
  copy: { id: string; barcode: string; shelfLocation: string };
  book: { id: string; title: string; isbn: string; coverUrl: string | null; authors: string[] };
  fines: Array<{ id: string; amount: number; status: string; reason: string }>;
}

interface LoanRules {
  loanDays: number;
  maxLoans: number;
  maxRenewals: number;
  holdDays: number;
  finePerDay: number;
  maxUnpaidFines: number;
}

interface ReservationItem {
  id: string;
  bookId: string;
  status: 'waiting' | 'ready' | 'fulfilled' | 'cancelled' | 'expired';
  createdAt: string;
  readyAt: string | null;
  expiresAt: string | null;
  queuePosition: number | null;
  peopleAhead: number;
  book: {
    id: string;
    title: string;
    isbn: string;
    coverUrl: string | null;
    authors: string[];
  };
}

type TabKey = 'loans' | 'reservations' | 'history';

const resStatusMap: Record<string, { label: string; tone: StatusTone }> = {
  ready: { label: 'Ready for pickup', tone: 'available' },
  waiting: { label: 'In queue', tone: 'dueSoon' },
  fulfilled: { label: 'Fulfilled', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'overdue' },
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function MyBooksContent() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const tabParam = searchParams.get('tab');
  const activeTab: TabKey =
    tabParam === 'reservations' ? 'reservations' : tabParam === 'history' ? 'history' : 'loans';

  const setTab = (tab: TabKey) => {
    router.push(`/my-books?tab=${tab}`);
  };

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [returnTarget, setReturnTarget] = useState<LoanItem | null>(null);
  const [returningId, setReturningId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ReservationItem | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [borrowTarget, setBorrowTarget] = useState<BorrowCandidate | null>(null);
  const [borrowing, setBorrowing] = useState(false);

  const {
    data: loansData,
    isLoading: loansLoading,
    isError: loansError,
  } = useQuery({
    queryKey: ['me', 'loans'],
    queryFn: async () =>
      (await apiRequest<{ active: LoanItem[]; history: LoanItem[]; rules: LoanRules }>('/me/loans'))
        .data,
    enabled: Boolean(user),
  });

  const {
    data: reservations = [],
    isLoading: resLoading,
    isError: resError,
  } = useQuery({
    queryKey: ['reservations', 'mine'],
    queryFn: async () => (await apiRequest<ReservationItem[]>('/reservations')).data,
    enabled: Boolean(user),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['me', 'loans'] });
    queryClient.invalidateQueries({ queryKey: ['reservations'] });
    queryClient.invalidateQueries({ queryKey: ['catalog'] });
    queryClient.invalidateQueries({ queryKey: ['book'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['fines'] });
  };

  const handleRenew = async (loan: LoanItem) => {
    setFeedback(null);
    setRenewingId(loan.id);
    try {
      const res = await apiRequest<{ dueAt: string; renewalsRemaining: number }>(
        `/loans/${loan.id}/renew`,
        { method: 'POST' },
      );
      setFeedback({
        tone: 'success',
        text: `Renewed "${loan.book.title}". New due date: ${fmtDate(res.data.dueAt)}. ${res.data.renewalsRemaining} ${res.data.renewalsRemaining === 1 ? 'renewal' : 'renewals'} left.`,
      });
      invalidateAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to renew this loan.',
      });
    } finally {
      setRenewingId(null);
    }
  };

  const handleReturnConfirm = async () => {
    if (!returnTarget) return;
    setFeedback(null);
    setReturningId(returnTarget.id);
    try {
      const res = await apiRequest<{
        overdueDays: number;
        fine: { amount: number } | null;
        heldForNextMember: { memberName: string } | null;
      }>(`/loans/${returnTarget.id}/return`, { method: 'POST' });

      const parts = [`Returned "${returnTarget.book.title}".`];
      if (res.data.fine && res.data.fine.amount > 0) {
        parts.push(
          `Returned ${res.data.overdueDays} ${res.data.overdueDays === 1 ? 'day' : 'days'} late — overdue fine of $${res.data.fine.amount.toFixed(2)} recorded.`,
        );
      }
      if (res.data.heldForNextMember) {
        parts.push('The copy has been placed on a 3-day hold for the next member in the queue.');
      }
      setFeedback({ tone: 'success', text: parts.join(' ') });
      setReturnTarget(null);
      invalidateAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to return this book.',
      });
    } finally {
      setReturningId(null);
    }
  };

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return;
    setFeedback(null);
    setCancellingId(cancelTarget.id);
    try {
      await apiRequest(`/reservations/${cancelTarget.id}`, { method: 'DELETE' });
      setFeedback({
        tone: 'success',
        text: `Reservation cancelled for "${cancelTarget.book.title}".`,
      });
      setCancelTarget(null);
      invalidateAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to cancel reservation.',
      });
    } finally {
      setCancellingId(null);
    }
  };

  const handleBorrowConfirm = async () => {
    if (!borrowTarget) return;
    setFeedback(null);
    setBorrowing(true);
    try {
      const res = await apiRequest<{ dueAt: string }>(`/books/${borrowTarget.id}/borrow`, {
        method: 'POST',
      });
      setFeedback({
        tone: 'success',
        text: `Borrowed "${borrowTarget.title}". Due back ${fmtDate(res.data.dueAt)}.`,
      });
      setBorrowTarget(null);
      invalidateAll();
      setTab('loans');
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to borrow this book.',
      });
    } finally {
      setBorrowing(false);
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
        <Alert tone="info" title="Sign in to view My Books">
          <Link href="/login?next=/my-books" className="font-semibold underline">
            Sign in with your library card
          </Link>{' '}
          to view current loans, reservations, due dates, and history.
        </Alert>
      </div>
    );
  }

  const activeLoans = (loansData?.active ?? [])
    .slice()
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  const historyLoans = loansData?.history ?? [];
  const rules = loansData?.rules;
  const activeReservations = reservations.filter(
    (r) => r.status === 'ready' || r.status === 'waiting',
  );
  const pastReservations = reservations.filter(
    (r) => r.status !== 'ready' && r.status !== 'waiting',
  );
  const orderedReservations = [...activeReservations, ...pastReservations];
  const overdueLoans = activeLoans.filter((l) => l.isOverdue);
  const liveOverdueTotal = overdueLoans.reduce((sum, l) => sum + l.estimatedFine, 0);

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            My Books
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {user.memberProfile?.memberNo
              ? `Library card ${user.memberProfile.memberNo}`
              : user.name}{' '}
            · {activeLoans.length} of {rules?.maxLoans ?? 5} active loans
            {overdueLoans.length > 0 ? (
              <span className="ml-2 font-semibold text-danger num-tabular">
                · {overdueLoans.length} overdue (${liveOverdueTotal.toFixed(2)} fine)
              </span>
            ) : null}
          </p>
        </div>

        <Link
          href="/catalog"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-ink transition-colors hover:bg-primary-hover"
        >
          Browse catalog
          <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
        </Link>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="My Books sections"
        className="no-scrollbar mt-5 flex gap-2 overflow-x-auto border-b border-line"
      >
        {(
          [
            { key: 'loans', label: `Current loans (${activeLoans.length})` },
            { key: 'reservations', label: `Reservations (${activeReservations.length})` },
            { key: 'history', label: `History (${historyLoans.length})` },
          ] as Array<{ key: TabKey; label: string }>
        ).map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => setTab(tab.key)}
              className={`min-h-[46px] shrink-0 whitespace-nowrap border-b-2 px-4 text-sm font-semibold transition-colors ${
                isActive
                  ? 'border-primary text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mt-6 space-y-5">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {returnTarget && (
          <ConfirmBar
            tone="warning"
            title={`Return "${returnTarget.book.title}"?`}
            description={
              returnTarget.isOverdue
                ? `This item is ${returnTarget.overdueDays} ${returnTarget.overdueDays === 1 ? 'day' : 'days'} overdue. Returning now records an overdue fine of $${returnTarget.estimatedFine.toFixed(2)}.`
                : 'Returning releases this copy immediately for other readers (or holds it for 3 days for the next person in the reservation queue).'
            }
            confirmLabel="Confirm return"
            isLoading={returningId === returnTarget.id}
            onConfirm={handleReturnConfirm}
            onCancel={() => setReturnTarget(null)}
          />
        )}

        {cancelTarget && (
          <ConfirmBar
            tone="error"
            title={`Cancel reservation for "${cancelTarget.book.title}"?`}
            description="If a copy is held for you, it will pass to the next person in the queue."
            confirmLabel="Confirm cancel"
            isLoading={cancellingId === cancelTarget.id}
            onConfirm={handleCancelConfirm}
            onCancel={() => setCancelTarget(null)}
          />
        )}

        {/* Current Loans Tab */}
        {activeTab === 'loans' && (
          <>
            {loansLoading ? (
              <div className="space-y-4" aria-busy="true">
                <SkeletonBlock className="h-32 w-full" />
                <SkeletonBlock className="h-32 w-full" />
              </div>
            ) : loansError ? (
              <Alert tone="error">Could not load your current loans. Refresh to retry.</Alert>
            ) : activeLoans.length === 0 ? (
              <div className="rounded-lg border border-line bg-surface/40 px-6 py-10 text-center">
                <BookOpen className="mx-auto h-8 w-8 text-ink-muted" aria-hidden="true" />
                <h2 className="mt-3 font-display text-xl font-bold text-ink">
                  No books currently borrowed
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Browse the catalog to borrow your next book for {rules?.loanDays ?? 14} days.
                </p>
                <Link
                  href="/catalog"
                  className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-ink hover:bg-primary-hover"
                >
                  Explore catalog
                </Link>
              </div>
            ) : (
              <ul className="space-y-3">
                {activeLoans.map((loan) => {
                  const rowHighlight = loan.isOverdue
                    ? 'border-danger-line bg-danger-bg/50'
                    : loan.isDueSoon
                      ? 'border-warn-line bg-warn-bg/45'
                      : 'border-line bg-surface/50';

                  const statusChip = loan.isOverdue ? (
                    <StatusChip
                      tone="overdue"
                      label={`Overdue ${loan.overdueDays} ${loan.overdueDays === 1 ? 'day' : 'days'}`}
                    />
                  ) : loan.isDueSoon ? (
                    <StatusChip
                      tone="dueSoon"
                      label={
                        loan.daysLeft === 0
                          ? 'Due today'
                          : loan.daysLeft === 1
                            ? 'Due in 1 day'
                            : `Due in ${loan.daysLeft} days`
                      }
                    />
                  ) : (
                    <StatusChip tone="available" label={`${loan.daysLeft} days left`} />
                  );

                  const renewBlockedReason = loan.isOverdue
                    ? 'Overdue loans cannot be renewed'
                    : loan.renewalsRemaining <= 0
                      ? 'No renewals left'
                      : loan.waitingQueueCount > 0
                        ? `${loan.waitingQueueCount} waiting in queue`
                        : null;

                  return (
                    <li
                      key={loan.id}
                      className={`flex flex-col gap-5 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${rowHighlight}`}
                    >
                      <div className="flex items-start gap-4">
                        <Link href={`/books/${loan.book.id}`} className="shrink-0">
                          <BookCover
                            title={loan.book.title}
                            authors={loan.book.authors}
                            coverUrl={loan.book.coverUrl}
                            size="sm"
                          />
                        </Link>
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {statusChip}
                            {loan.isOverdue && (
                              <span className="rounded-sm border border-danger-line bg-bg px-2 py-0.5 text-xs font-bold text-danger num-tabular">
                                Fine: ${loan.estimatedFine.toFixed(2)}
                              </span>
                            )}
                          </div>

                          <Link
                            href={`/books/${loan.book.id}`}
                            className="block font-display text-xl font-bold leading-snug text-ink hover:text-primary hover:underline"
                          >
                            {loan.book.title}
                          </Link>

                          <p className="text-sm text-ink-muted">
                            {loan.book.authors.join(', ') || 'Unknown author'}
                          </p>

                          <dl className="flex flex-wrap gap-x-6 gap-y-1 pt-1 text-xs text-ink-muted num-tabular">
                            <div>
                              <dt className="inline">Borrowed: </dt>
                              <dd className="inline font-semibold text-ink">
                                {fmtDate(loan.issuedAt)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline">Due: </dt>
                              <dd
                                className={`inline font-semibold ${
                                  loan.isOverdue
                                    ? 'text-danger'
                                    : loan.isDueSoon
                                      ? 'text-warn'
                                      : 'text-ink'
                                }`}
                              >
                                {fmtDate(loan.dueAt)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline">Renewals left: </dt>
                              <dd className="inline font-semibold text-ink">
                                {loan.renewalsRemaining} of {loan.maxRenewals}
                              </dd>
                            </div>
                          </dl>

                          {renewBlockedReason && (
                            <p className="text-xs text-ink-muted">{renewBlockedReason}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={Boolean(renewBlockedReason)}
                          isLoading={renewingId === loan.id}
                          onClick={() => handleRenew(loan)}
                        >
                          <ArrowsClockwise className="h-4 w-4" weight="regular" aria-hidden="true" />
                          Renew
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          isLoading={returningId === loan.id}
                          onClick={() => {
                            setCancelTarget(null);
                            setReturnTarget(loan);
                          }}
                        >
                          <ArrowUUpLeft className="h-4 w-4" weight="bold" aria-hidden="true" />
                          Return
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {/* Reservations Tab */}
        {activeTab === 'reservations' && (
          <>
            {resLoading ? (
              <div className="space-y-4" aria-busy="true">
                <SkeletonBlock className="h-28 w-full" />
              </div>
            ) : resError ? (
              <Alert tone="error">Could not load your reservations. Refresh to retry.</Alert>
            ) : orderedReservations.length === 0 ? (
              <div className="rounded-lg border border-line bg-surface/40 px-6 py-10 text-center">
                <BookmarkSimple className="mx-auto h-8 w-8 text-ink-muted" aria-hidden="true" />
                <h2 className="mt-3 font-display text-xl font-bold text-ink">No reservations yet</h2>
                <p className="mt-1 text-sm text-ink-muted">
                  When all copies of a title are checked out, reserve it to hold the next returned
                  copy for 3 days.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {orderedReservations.map((r) => {
                  const st = resStatusMap[r.status] ?? {
                    label: r.status,
                    tone: 'neutral' as StatusTone,
                  };
                  const canCancel = r.status === 'waiting' || r.status === 'ready';
                  return (
                    <li
                      key={r.id}
                      className={`flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
                        r.status === 'ready'
                          ? 'border-ok-line bg-ok-bg/40'
                          : 'border-line bg-surface/50'
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <Link href={`/books/${r.book.id}`} className="shrink-0">
                          <BookCover
                            title={r.book.title}
                            authors={r.book.authors}
                            coverUrl={r.book.coverUrl}
                            size="sm"
                          />
                        </Link>
                        <div className="min-w-0 space-y-1">
                          <StatusChip tone={st.tone} label={st.label} />
                          <Link
                            href={`/books/${r.book.id}`}
                            className="block font-display text-xl font-bold leading-snug text-ink hover:text-primary hover:underline"
                          >
                            {r.book.title}
                          </Link>
                          <p className="text-sm text-ink-muted">
                            {r.book.authors.join(', ') || 'Unknown author'}
                          </p>
                          <p className="text-xs text-ink-muted num-tabular">
                            {r.status === 'ready' && r.expiresAt
                              ? `Held for pickup until ${fmtDate(r.expiresAt)}`
                              : r.status === 'waiting'
                                ? r.peopleAhead === 0
                                  ? 'You are next in the queue'
                                  : `Position #${r.queuePosition ?? 1} (${r.peopleAhead} ahead)`
                                : `Requested ${fmtDate(r.createdAt)}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
                        {r.status === 'ready' && (
                          <Button
                            size="sm"
                            onClick={() =>
                              setBorrowTarget({
                                id: r.book.id,
                                title: r.book.title,
                                authors: r.book.authors,
                                coverUrl: r.book.coverUrl,
                                isHeldCopy: true,
                              })
                            }
                          >
                            Borrow now
                          </Button>
                        )}
                        {canCancel && (
                          <Button
                            variant="outline"
                            size="sm"
                            isLoading={cancellingId === r.id}
                            onClick={() => {
                              setReturnTarget(null);
                              setCancelTarget(r);
                            }}
                          >
                            <XCircle className="h-4 w-4" weight="regular" aria-hidden="true" />
                            Cancel reservation
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {/* History Tab */}
        {activeTab === 'history' && (
          <>
            {loansLoading ? (
              <SkeletonBlock className="h-40 w-full" />
            ) : historyLoans.length === 0 ? (
              <p className="border-y border-line py-10 text-center text-sm text-ink-muted">
                No returned books in your borrowing history yet.
              </p>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {historyLoans.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-4">
                      <Link href={`/books/${item.book.id}`} className="shrink-0">
                        <BookCover
                          title={item.book.title}
                          authors={item.book.authors}
                          coverUrl={item.book.coverUrl}
                          size="xs"
                        />
                      </Link>
                      <div className="min-w-0">
                        <Link
                          href={`/books/${item.book.id}`}
                          className="font-display text-lg font-bold text-ink hover:text-primary hover:underline"
                        >
                          {item.book.title}
                        </Link>
                        <p className="text-xs text-ink-muted">
                          {item.book.authors.join(', ') || 'Unknown author'}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted num-tabular">
                          Borrowed {fmtDate(item.issuedAt)} · Due {fmtDate(item.dueAt)} · Returned{' '}
                          {item.returnedAt ? fmtDate(item.returnedAt) : '—'}
                        </p>
                      </div>
                    </div>

                    {item.estimatedFine > 0 ? (
                      <span className="shrink-0 rounded-sm border border-line-strong px-2.5 py-1 text-xs font-semibold text-ink num-tabular">
                        Fine: ${item.estimatedFine.toFixed(2)}
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs font-semibold text-ok">Returned on time</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <BorrowConfirmModal
        book={borrowTarget}
        loanDays={rules?.loanDays ?? 14}
        maxLoans={rules?.maxLoans ?? 5}
        maxRenewals={rules?.maxRenewals ?? 2}
        finePerDay={rules?.finePerDay ?? 1.0}
        busy={borrowing}
        onConfirm={handleBorrowConfirm}
        onClose={() => setBorrowTarget(null)}
      />
    </div>
  );
}

export default function MyBooksPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-page px-4 py-10 md:px-8">
          <PageHeaderSkeleton />
        </div>
      }
    >
      <MyBooksContent />
    </Suspense>
  );
}
