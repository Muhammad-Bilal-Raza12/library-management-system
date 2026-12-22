'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BookmarkSimple, BookOpen, MapPin } from '@phosphor-icons/react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { useAuth } from '@/components/providers';
import { BookCover } from '@/components/ui/BookCover';
import { BorrowConfirmModal } from '@/components/ui/BorrowConfirmModal';
import { StatusChip, StatusTone } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { PageHeaderSkeleton } from '@/components/ui/Skeleton';

interface BookDetail {
  id: string;
  isbn: string;
  isbn10?: string | null;
  title: string;
  subtitle: string | null;
  description: string | null;
  publisher: string | null;
  year: number | null;
  language: string;
  genres?: string | null;
  coverUrl: string | null;
  averageRating?: number | null;
  ratingsCount?: number;
  hasProperCover?: boolean;
  mature?: boolean;
  replacementPrice: number | null;
  archived: boolean;
  category: { id: string; name: string; parent: { id: string; name: string } | null };
  authors: Array<{ id: string; name: string }>;
  totalCopies: number;
  availableCopies: number;
  earliestReturnDate: string | null;
  waitingQueueCount: number;
  myActiveLoan: {
    id: string;
    issuedAt: string;
    dueAt: string;
    renewCount: number;
    renewalsRemaining: number;
  } | null;
  myReservation: {
    id: string;
    status: string;
    expiresAt: string | null;
    queuePosition: number | null;
  } | null;
  lendingRules?: {
    loanDays: number;
    maxLoans: number;
    maxRenewals: number;
    holdDays: number;
    finePerDay: number;
    maxUnpaidFines: number;
  };
  copies: Array<{
    id: string;
    barcode: string;
    shelfLocation: string;
    condition: string;
    status: 'available' | 'on_loan' | 'reserved' | 'lost' | 'damaged' | 'withdrawn';
    dueAt: string | null;
  }>;
}

const copyStatusDisplay: Record<string, { label: string; tone: StatusTone }> = {
  available: { label: 'Available', tone: 'available' },
  on_loan: { label: 'On loan', tone: 'dueSoon' },
  reserved: { label: 'Reserved', tone: 'dueSoon' },
  lost: { label: 'Lost', tone: 'overdue' },
  damaged: { label: 'Damaged', tone: 'overdue' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

export default function BookDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const bookId = params.id;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [reserveBusy, setReserveBusy] = useState(false);
  const [borrowModalOpen, setBorrowModalOpen] = useState(false);
  const [borrowBusy, setBorrowBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const { data: book, isLoading, isError, error } = useQuery({
    queryKey: ['book', bookId],
    queryFn: async () => (await apiRequest<BookDetail>(`/books/${bookId}`)).data,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['book', bookId] });
    queryClient.invalidateQueries({ queryKey: ['catalog'] });
    queryClient.invalidateQueries({ queryKey: ['me', 'loans'] });
    queryClient.invalidateQueries({ queryKey: ['reservations'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleBorrowConfirm = async () => {
    if (!book) return;
    setFeedback(null);
    setBorrowBusy(true);
    try {
      const res = await apiRequest<{ dueAt: string; availableCopies: number }>(
        `/books/${bookId}/borrow`,
        { method: 'POST' },
      );
      const dueStr = new Date(res.data.dueAt).toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      setFeedback({
        tone: 'success',
        text: `Borrowed "${book.title}". Due back ${dueStr}. View and manage it in My Books.`,
      });
      setBorrowModalOpen(false);
      invalidateAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to borrow this book.',
      });
      setBorrowModalOpen(false);
    } finally {
      setBorrowBusy(false);
    }
  };

  const handleReserve = async () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/books/${bookId}`)}`);
      return;
    }
    setFeedback(null);
    setReserveBusy(true);
    try {
      const res = await apiRequest<{ queuePosition: number; peopleAhead: number }>(
        '/reservations',
        {
          method: 'POST',
          body: JSON.stringify({ bookId }),
        },
      );
      const ahead = res.data.peopleAhead;
      setFeedback({
        tone: 'success',
        text:
          ahead === 0
            ? 'Reservation confirmed. You are next in line when a copy returns.'
            : `Reservation confirmed. ${ahead} ${ahead === 1 ? 'person is' : 'people are'} ahead of you in the queue.`,
      });
      invalidateAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to place reservation.',
      });
    } finally {
      setReserveBusy(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (isError || !book) {
    return (
      <div className="mx-auto max-w-page space-y-4 px-4 py-10 md:px-8">
        <Alert tone="error" title="Title unavailable">
          {error instanceof Error ? error.message : 'This book could not be found.'}
        </Alert>
        <Link
          href="/catalog"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-surface"
        >
          <ArrowLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
          Back to catalog
        </Link>
      </div>
    );
  }

  const authorNames = book.authors.map((a) => a.name);
  const rules = book.lendingRules;
  const loginBackHref = `/login?next=${encodeURIComponent(`/books/${book.id}`)}`;

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <Link
        href="/catalog"
        className="inline-flex min-h-[40px] items-center gap-2 rounded-md px-2 text-sm font-semibold text-ink-muted hover:bg-surface hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
        Back to catalog
      </Link>

      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Cover & shelf availability */}
        <aside className="flex flex-col items-start gap-6 lg:col-span-3">
          <BookCover
            title={book.title}
            authors={authorNames}
            coverUrl={book.coverUrl}
            size="lg"
            fit="contain"
          />

          <div className="w-full space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">Shelf status</span>
              <StatusChip
                tone={book.availableCopies > 0 ? 'available' : 'dueSoon'}
                label={
                  book.availableCopies > 0
                    ? `${book.availableCopies} of ${book.totalCopies} available`
                    : 'All copies out'
                }
              />
            </div>

            {book.myActiveLoan ? (
              <div className="space-y-2.5">
                <Alert tone="success">
                  You currently have this book borrowed (due{' '}
                  {new Date(book.myActiveLoan.dueAt).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                  ).
                </Alert>
                <Link
                  href="/my-books"
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-surface"
                >
                  Manage in My Books
                </Link>
              </div>
            ) : book.myReservation?.status === 'ready' ? (
              <div className="space-y-2.5">
                <Alert tone="info">
                  Your reserved copy is ready
                  {book.myReservation.expiresAt
                    ? ` until ${new Date(book.myReservation.expiresAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                      })}`
                    : ''}
                  .
                </Alert>
                <Button
                  type="button"
                  onClick={() => setBorrowModalOpen(true)}
                  className="w-full"
                >
                  <BookOpen className="h-4 w-4" weight="bold" aria-hidden="true" />
                  Borrow held copy
                </Button>
              </div>
            ) : book.availableCopies > 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-ink-muted">
                  Standard {rules?.loanDays ?? 14}-day loan · up to {rules?.maxRenewals ?? 2}{' '}
                  renewals · ${(rules?.finePerDay ?? 1).toFixed(2)}/day overdue fine.
                </p>
                {user ? (
                  <Button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setBorrowModalOpen(true);
                    }}
                    className="w-full"
                  >
                    <BookOpen className="h-4 w-4" weight="bold" aria-hidden="true" />
                    Borrow
                  </Button>
                ) : (
                  <Link
                    href={loginBackHref}
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-ink hover:bg-primary-hover"
                  >
                    Sign in to borrow
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-ink-muted">
                  {book.waitingQueueCount === 0
                    ? 'No one is waiting in the queue.'
                    : `${book.waitingQueueCount} ${book.waitingQueueCount === 1 ? 'person is' : 'people are'} waiting in the queue.`}
                </p>
                {book.earliestReturnDate && (
                  <p className="text-sm text-ink-muted">
                    Earliest expected return{' '}
                    <span className="font-semibold text-ink">
                      {new Date(book.earliestReturnDate).toLocaleDateString('en-GB', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                      })}
                    </span>
                  </p>
                )}

                {book.myReservation ? (
                  <div className="space-y-2.5">
                    <Alert tone="info">
                      You are #{book.myReservation.queuePosition ?? 1} in the reservation queue.
                    </Alert>
                    <Link
                      href="/my-books?tab=reservations"
                      className="inline-flex min-h-[40px] w-full items-center justify-center rounded-md border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-surface"
                    >
                      View in My Books
                    </Link>
                  </div>
                ) : user ? (
                  <Button
                    type="button"
                    onClick={handleReserve}
                    isLoading={reserveBusy}
                    className="w-full"
                  >
                    <BookmarkSimple className="h-4 w-4" weight="regular" aria-hidden="true" />
                    Reserve
                  </Button>
                ) : (
                  <Link
                    href={loginBackHref}
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-ink hover:bg-primary-hover"
                  >
                    Sign in to reserve
                  </Link>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Bibliographic record and physical copies ledger */}
        <section className="space-y-8 lg:col-span-9">
          {feedback && (
            <Alert tone={feedback.tone}>
              {feedback.text}{' '}
              {feedback.tone === 'success' && (
                <Link href="/my-books" className="font-semibold underline">
                  Open My Books
                </Link>
              )}
            </Alert>
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/catalog?category=${encodeURIComponent(book.category.name)}`}
                className="text-sm font-semibold text-primary hover:underline dark:text-accent"
              >
                {book.category.parent ? `${book.category.parent.name} / ` : ''}
                {book.category.name}
              </Link>
              {book.mature && (
                <span className="rounded-sm border border-danger-line bg-danger-bg px-2 py-0.5 text-xs font-bold leading-none text-danger">
                  18+ Mature content
                </span>
              )}
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              {book.title}
            </h1>
            {book.subtitle && <p className="mt-2 text-lg text-ink-muted">{book.subtitle}</p>}
            <p className="mt-2 text-base font-semibold text-ink">By {authorNames.join(', ')}</p>
            {book.averageRating != null && (book.ratingsCount ?? 0) > 0 && (
              <p className="mt-1.5 text-sm text-ink-muted num-tabular">
                <span className="font-semibold text-primary">
                  ★ {book.averageRating.toFixed(2)}
                </span>{' '}
                / 5 · {book.ratingsCount!.toLocaleString()} reader ratings
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-6 border-y border-line py-5 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-ink-muted">ISBN-13</dt>
              <dd className="mt-1 font-semibold text-ink num-tabular">{book.isbn}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">ISBN-10</dt>
              <dd className="mt-1 font-semibold text-ink num-tabular">{book.isbn10 ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Publication year</dt>
              <dd className="mt-1 font-semibold text-ink num-tabular">{book.year ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Language</dt>
              <dd className="mt-1 font-semibold text-ink">{book.language}</dd>
            </div>
          </dl>

          {book.genres && (
            <div className="flex flex-wrap gap-2">
              {book.genres
                .split(',')
                .map((g) => g.trim())
                .filter(Boolean)
                .map((g) => (
                  <Link
                    key={g}
                    href={`/catalog?q=${encodeURIComponent(g)}`}
                    className="rounded-sm border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted hover:border-primary hover:text-ink"
                  >
                    {g}
                  </Link>
                ))}
            </div>
          )}

          {book.description && (
            <div className="space-y-2">
              <h2 className="font-display text-xl font-bold text-ink">About this edition</h2>
              <p className="max-w-3xl text-base leading-relaxed text-ink-muted">
                {book.description}
              </p>
            </div>
          )}

          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold text-ink">
              Physical copies ({book.copies.length})
            </h2>

            {book.copies.length === 0 ? (
              <p className="border-t border-line py-6 text-sm text-ink-muted">
                No physical copies are registered for this title yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="font-semibold text-ink-muted">
                      <th className="py-3 pr-4">Barcode</th>
                      <th className="py-3 pr-4">Shelf location</th>
                      <th className="py-3 pr-4">Condition</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3">Expected return</th>
                    </tr>
                  </thead>
                  <tbody>
                    {book.copies.map((copy) => {
                      const st = copyStatusDisplay[copy.status] ?? {
                        label: copy.status,
                        tone: 'neutral' as StatusTone,
                      };
                      return (
                        <tr key={copy.id} className="hover:bg-surface">
                          <td className="py-3 pr-4 font-semibold text-ink num-tabular">
                            {copy.barcode}
                          </td>
                          <td className="py-3 pr-4 text-ink num-tabular">
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin
                                className="h-4 w-4 text-ink-muted"
                                weight="regular"
                                aria-hidden="true"
                              />
                              {copy.shelfLocation}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-ink-muted">{copy.condition}</td>
                          <td className="py-3 pr-4">
                            <StatusChip tone={st.tone} label={st.label} />
                          </td>
                          <td className="py-3 text-ink-muted">
                            {copy.dueAt
                              ? new Date(copy.dueAt).toLocaleDateString('en-GB', {
                                  weekday: 'short',
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>

      <BorrowConfirmModal
        book={
          borrowModalOpen
            ? {
                id: book.id,
                title: book.title,
                authors: authorNames,
                coverUrl: book.coverUrl,
                isHeldCopy: book.myReservation?.status === 'ready',
              }
            : null
        }
        loanDays={rules?.loanDays ?? 14}
        maxLoans={rules?.maxLoans ?? 5}
        maxRenewals={rules?.maxRenewals ?? 2}
        finePerDay={rules?.finePerDay ?? 1.0}
        busy={borrowBusy}
        onConfirm={handleBorrowConfirm}
        onClose={() => setBorrowModalOpen(false)}
      />
    </div>
  );
}
