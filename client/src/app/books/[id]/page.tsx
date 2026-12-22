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
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line-secondary bg-action-tertiary px-3 py-2 button-sm text-txt-primary hover:bg-action-tertiary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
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
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 body-5 text-txt-secondary transition-colors duration-300 ease-curve hover:bg-surface-secondary hover:text-txt-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
      >
        <ArrowLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
        Back to catalog
      </Link>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left column: Cover and reservation action */}
        <aside className="lg:col-span-3">
          <div className="flex flex-col items-start gap-6">
            <BookCover
              title={book.title}
              authors={authorNames}
              coverUrl={book.coverUrl}
              size="lg"
            />

            <div className="surface-card w-full p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="caption-3 uppercase text-txt-tertiary">Shelf status</span>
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
                <p className="mt-3 body-6 text-txt-secondary">
                  Pick up an available copy from the stacks and bring it to the circulation desk
                  with your library card.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="body-6 text-txt-secondary">
                    No copies available.{' '}
                    {book.waitingQueueCount === 0
                      ? 'No one is waiting in the queue.'
                      : `${book.waitingQueueCount} ${book.waitingQueueCount === 1 ? 'person is' : 'people are'} ahead in the queue.`}
                  </p>
                  {book.earliestReturnDate && (
                    <p className="caption-5 text-txt-tertiary">
                      Earliest expected return{' '}
                      <span className="caption-4 text-txt-primary">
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
                      <BookmarkSimple className="h-4 w-4" weight="regular" aria-hidden="true" />
                      Reserve this title
                    </Button>
                  ) : (
                    <Link
                      href="/login"
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-line-action-primary bg-action-primary px-3 py-2 button-md text-txt-on-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-primary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                    >
                      Sign in to place a hold
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Right column: Bibliographic record and physical copies table */}
        <section className="space-y-8 lg:col-span-9">
          {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

          <div>
            <p className="caption-3 uppercase text-txt-accent">
              {book.category.parent ? `${book.category.parent.name} / ` : ''}
              {book.category.name}
            </p>
            <h1 className="mt-2 heading-3 text-txt-primary">{book.title}</h1>
            {book.subtitle && <p className="mt-2 title-1 text-txt-secondary">{book.subtitle}</p>}
            <p className="mt-2 body-2 text-txt-primary">By {authorNames.join(', ')}</p>
          </div>

          <dl className="surface-card grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
            <div>
              <dt className="caption-5 text-txt-tertiary">ISBN</dt>
              <dd className="mt-1 data-mono body-6 text-txt-primary">{book.isbn}</dd>
            </div>
            <div>
              <dt className="caption-5 text-txt-tertiary">Publisher</dt>
              <dd className="mt-1 body-6 text-txt-primary">{book.publisher ?? '—'}</dd>
            </div>
            <div>
              <dt className="caption-5 text-txt-tertiary">Publication year</dt>
              <dd className="mt-1 data-mono body-6 text-txt-primary">{book.year ?? '—'}</dd>
            </div>
            <div>
              <dt className="caption-5 text-txt-tertiary">Language</dt>
              <dd className="mt-1 body-6 text-txt-primary">{book.language}</dd>
            </div>
          </dl>

          {book.description && (
            <div className="space-y-2">
              <h2 className="heading-6 text-txt-primary">About this edition</h2>
              <p className="max-w-3xl body-3 text-txt-secondary">{book.description}</p>
            </div>
          )}

          <div className="space-y-3">
            <h2 className="heading-6 text-txt-primary">
              Physical copies ({book.copies.length})
            </h2>

            {book.copies.length === 0 ? (
              <div className="surface-card p-6 body-6 text-txt-secondary">
                No physical copies are currently registered for this title.
              </div>
            ) : (
              <div className="surface-card overflow-x-auto">
                <table className="data-table w-full border-collapse text-left body-6">
                  <thead>
                    <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
                      <th className="px-4 py-3">Barcode</th>
                      <th className="px-4 py-3">Shelf location</th>
                      <th className="px-4 py-3">Condition</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Expected return</th>
                    </tr>
                  </thead>
                  <tbody>
                    {book.copies.map((copy) => {
                      const st = copyStatusDisplay[copy.status] ?? {
                        label: copy.status,
                        tone: 'neutral' as StatusTone,
                      };
                      return (
                        <tr
                          key={copy.id}
                          className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
                        >
                          <td className="px-4 py-3 data-mono caption-5 text-txt-primary">
                            {copy.barcode}
                          </td>
                          <td className="px-4 py-3 data-mono caption-5 text-txt-primary">
                            <span className="inline-flex items-center gap-2">
                              <MapPin
                                className="h-4 w-4 shrink-0 text-ico-subtle"
                                weight="regular"
                                aria-hidden="true"
                              />
                              {copy.shelfLocation}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-txt-secondary">{copy.condition}</td>
                          <td className="px-4 py-3">
                            <StatusChip tone={st.tone} label={st.label} />
                          </td>
                          <td className="px-4 py-3 text-txt-secondary">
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
