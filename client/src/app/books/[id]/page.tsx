'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BookmarkSimple, MapPin } from '@phosphor-icons/react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { useAuth } from '@/components/providers';
import { BookCover } from '@/components/ui/BookCover';
import { StatusChip, StatusTone } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { PageHeaderSkeleton } from '@/components/ui/Skeleton';

interface BookDetail {
  id: string;
  isbn: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  publisher: string | null;
  year: number | null;
  language: string;
  coverUrl: string | null;
  replacementPrice: number | null;
  archived: boolean;
  category: { id: string; name: string; parent: { id: string; name: string } | null };
  authors: Array<{ id: string; name: string }>;
  totalCopies: number;
  availableCopies: number;
  earliestReturnDate: string | null;
  waitingQueueCount: number;
  myReservation: {
    id: string;
    status: string;
    expiresAt: string | null;
    queuePosition: number | null;
  } | null;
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
  const bookId = params.id;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [reserveBusy, setReserveBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const { data: book, isLoading, isError, error } = useQuery({
    queryKey: ['book', bookId],
    queryFn: async () => (await apiRequest<BookDetail>(`/books/${bookId}`)).data,
  });

  const handleReserve = async () => {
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
      queryClient.invalidateQueries({ queryKey: ['book', bookId] });
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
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
          />

          <div className="w-full space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">Shelf status</span>
              <StatusChip
                tone={book.availableCopies > 0 ? 'available' : 'dueSoon'}
                label={
                  book.availableCopies > 0
                    ? `${book.availableCopies} available`
                    : 'All copies out'
                }
              />
            </div>

            {book.availableCopies > 0 ? (
              <p className="text-sm text-ink-muted">
                Pick up a copy from the stacks and bring it to the circulation desk with your
                library card.
              </p>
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
                  <Alert tone="info">
                    {book.myReservation.status === 'ready'
                      ? 'Your hold is ready for pickup at the circulation desk.'
                      : `You are #${book.myReservation.queuePosition ?? 1} in the queue.`}
                  </Alert>
                ) : user ? (
                  <Button
                    type="button"
                    onClick={handleReserve}
                    isLoading={reserveBusy}
                    className="w-full"
                  >
                    <BookmarkSimple className="h-4 w-4" weight="regular" aria-hidden="true" />
                    Reserve this title
                  </Button>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-ink hover:bg-primary-hover"
                  >
                    Sign in to place a hold
                  </Link>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Bibliographic record and physical copies ledger */}
        <section className="space-y-8 lg:col-span-9">
          {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

          <div>
            <Link
              href={`/catalog?category=${encodeURIComponent(book.category.name)}`}
              className="text-sm font-semibold text-primary hover:underline dark:text-accent"
            >
              {book.category.parent ? `${book.category.parent.name} / ` : ''}
              {book.category.name}
            </Link>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              {book.title}
            </h1>
            {book.subtitle && <p className="mt-2 text-lg text-ink-muted">{book.subtitle}</p>}
            <p className="mt-2 text-base font-semibold text-ink">By {authorNames.join(', ')}</p>
          </div>

          <dl className="grid grid-cols-2 gap-6 border-y border-line py-5 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-ink-muted">ISBN</dt>
              <dd className="mt-1 font-semibold text-ink num-tabular">{book.isbn}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Publisher</dt>
              <dd className="mt-1 font-semibold text-ink">{book.publisher ?? '—'}</dd>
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
                              <MapPin className="h-4 w-4 text-ink-muted" weight="regular" aria-hidden="true" />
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
    </div>
  );
}
