'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BookmarkPlus, MapPin } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { useAuth } from '@/components/providers';
import { BookCover } from '@/components/ui/BookCover';
import { StatusChip, StatusTone } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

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
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <p className="text-sm text-ink-muted">Loading title details...</p>
      </div>
    );
  }

  if (isError || !book) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <Alert tone="error" title="Title unavailable">
          {error instanceof Error ? error.message : 'This book could not be found.'}
        </Alert>
      </div>
    );
  }

  const authorNames = book.authors.map((a) => a.name);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
      <Link
        href="/catalog"
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-brand-primary"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        Back to catalog
      </Link>

      <div className="mt-4 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left column: Cover & reservation action */}
        <aside className="lg:col-span-3">
          <div className="flex flex-col items-start gap-5">
            <BookCover
              title={book.title}
              authors={authorNames}
              coverUrl={book.coverUrl}
              size="lg"
            />

            <div className="w-full rounded-md border border-border-subtle bg-bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Shelf Status
                </span>
                <StatusChip
                  tone={book.availableCopies > 0 ? 'available' : 'dueSoon'}
                  label={
                    book.availableCopies > 0
                      ? `${book.availableCopies} available`
                      : 'No copies available'
                  }
                />
              </div>

              {book.availableCopies > 0 ? (
                <p className="mt-3 text-sm text-ink-secondary">
                  Pick up an available copy from the stacks and bring it to the circulation desk
                  with your library card.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="text-sm text-ink-secondary">
                    No copies available.{' '}
                    {book.waitingQueueCount === 0
                      ? 'No one is waiting in the queue.'
                      : `${book.waitingQueueCount} ${book.waitingQueueCount === 1 ? 'person is' : 'people are'} ahead in the queue.`}
                  </p>
                  {book.earliestReturnDate && (
                    <p className="text-xs text-ink-muted">
                      Earliest expected return:{' '}
                      <span className="font-medium text-ink-primary">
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
                        : `You are #${book.myReservation.queuePosition ?? 1} in the reservation queue.`}
                    </Alert>
                  ) : user ? (
                    <Button
                      type="button"
                      onClick={handleReserve}
                      isLoading={reserveBusy}
                      className="w-full"
                    >
                      <BookmarkPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      Reserve this title
                    </Button>
                  ) : (
                    <Link
                      href="/login"
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-brand-primary px-4 text-sm font-medium text-ink-inverse hover:bg-brand-primaryHover"
                    >
                      Sign in to place a hold
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Right column: Bibliographic record & physical copies table */}
        <section className="space-y-8 lg:col-span-9">
          {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-accent">
              {book.category.parent ? `${book.category.parent.name} / ` : ''}
              {book.category.name}
            </p>
            <h1 className="mt-1.5 font-serif text-2xl font-semibold text-ink-primary">
              {book.title}
            </h1>
            {book.subtitle && (
              <p className="mt-1 font-serif text-lg text-ink-secondary">{book.subtitle}</p>
            )}
            <p className="mt-2 text-base font-medium text-ink-primary">
              By {authorNames.join(', ')}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-4 rounded-md border border-border-subtle bg-bg-surface p-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-ink-muted">ISBN</dt>
              <dd className="mt-0.5 font-mono text-ink-primary">{book.isbn}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Publisher</dt>
              <dd className="mt-0.5 text-ink-primary">{book.publisher ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Publication Year</dt>
              <dd className="mt-0.5 text-ink-primary">{book.year ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Language</dt>
              <dd className="mt-0.5 text-ink-primary">{book.language}</dd>
            </div>
          </dl>

          {book.description && (
            <div>
              <h2 className="font-serif text-lg font-semibold text-ink-primary">About this edition</h2>
              <p className="mt-2 max-w-3xl text-base leading-relaxed text-ink-secondary">
                {book.description}
              </p>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                Physical Copies ({book.copies.length})
              </h2>
            </div>

            {book.copies.length === 0 ? (
              <p className="mt-3 rounded-md border border-border-subtle bg-bg-surface p-4 text-sm text-ink-secondary">
                No physical copies are currently registered for this title.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      <th className="px-4 py-3">Barcode</th>
                      <th className="px-4 py-3">Shelf Location</th>
                      <th className="px-4 py-3">Condition</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Expected Return</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {book.copies.map((copy) => {
                      const st = copyStatusDisplay[copy.status] ?? {
                        label: copy.status,
                        tone: 'neutral' as StatusTone,
                      };
                      return (
                        <tr key={copy.id} className="hover:bg-bg-subtle">
                          <td className="px-4 py-3 font-mono text-xs text-ink-primary">
                            {copy.barcode}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-ink-primary">
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin
                                className="h-3.5 w-3.5 text-ink-muted"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              {copy.shelfLocation}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-ink-secondary">{copy.condition}</td>
                          <td className="px-4 py-3">
                            <StatusChip tone={st.tone} label={st.label} />
                          </td>
                          <td className="px-4 py-3 text-ink-secondary">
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
