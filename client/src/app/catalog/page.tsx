'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CaretLeft, CaretRight, SlidersHorizontal, X } from '@phosphor-icons/react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { useAuth } from '@/components/providers';
import { BookCover } from '@/components/ui/BookCover';
import { BookSearchAutocomplete } from '@/components/ui/BookSearchAutocomplete';
import { BorrowCandidate, BorrowConfirmModal } from '@/components/ui/BorrowConfirmModal';
import { StatusChip } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { PageHeaderSkeleton, SkeletonBlock } from '@/components/ui/Skeleton';

interface CatalogBook {
  id: string;
  isbn: string;
  title: string;
  subtitle: string | null;
  publisher: string | null;
  year: number | null;
  language: string;
  coverUrl: string | null;
  category: { id: string; name: string };
  authors: Array<{ id: string; name: string }>;
  shelfLocation: string | null;
  totalCopies: number;
  availableCopies: number;
  earliestReturnDate: string | null;
  activeReservationsCount: number;
  myActiveLoanId?: string | null;
  myReservation?: { id: string; status: string } | null;
}

interface CatalogMeta {
  categories: Array<{ id: string; name: string; parentName: string | null; bookCount: number }>;
  languages: string[];
}

function CatalogContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [qInput, setQInput] = useState(searchParams.get('q') ?? '');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [borrowTarget, setBorrowTarget] = useState<BorrowCandidate | null>(null);
  const [borrowBusy, setBorrowBusy] = useState(false);
  const [reserveBusyId, setReserveBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const q = searchParams.get('q') ?? '';
  const category = searchParams.get('category') ?? '';
  const available = searchParams.get('available') ?? '';
  const language = searchParams.get('language') ?? '';
  const yearFrom = searchParams.get('yearFrom') ?? '';
  const yearTo = searchParams.get('yearTo') ?? '';
  const sort = searchParams.get('sort') ?? 'title_asc';
  const page = Number(searchParams.get('page') ?? '1') || 1;

  useEffect(() => {
    setQInput(searchParams.get('q') ?? '');
  }, [searchParams]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  const updateParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in patch)) next.set('page', '1');
    router.push(`/catalog?${next.toString()}`);
  };

  const { data: meta } = useQuery({
    queryKey: ['catalog', 'meta'],
    queryFn: async () => (await apiRequest<CatalogMeta>('/books/meta')).data,
    staleTime: 5 * 60_000,
  });

  const queryString = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(category ? { category } : {}),
    ...(available ? { available } : {}),
    ...(language ? { language } : {}),
    ...(yearFrom ? { yearFrom } : {}),
    ...(yearTo ? { yearTo } : {}),
    sort,
    page: String(page),
    limit: '24',
  }).toString();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['catalog', 'books', queryString],
    queryFn: () => apiRequest<CatalogBook[]>(`/books?${queryString}`),
  });

  const books = data?.data ?? [];
  const pagination = data?.pagination;
  const activeFilterCount = [q, category, available, language, yearFrom, yearTo].filter(Boolean).length;

  const handleSearchSubmit = (raw: string) => {
    updateParams({ q: raw.trim() || null });
  };

  const invalidateCatalogData = () => {
    queryClient.invalidateQueries({ queryKey: ['catalog'] });
    queryClient.invalidateQueries({ queryKey: ['book'] });
    queryClient.invalidateQueries({ queryKey: ['me', 'loans'] });
    queryClient.invalidateQueries({ queryKey: ['reservations'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleBorrowClick = (book: CatalogBook, isHeldCopy = false) => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/books/${book.id}`)}`);
      return;
    }
    setFeedback(null);
    setBorrowTarget({
      id: book.id,
      title: book.title,
      authors: book.authors.map((a) => a.name),
      coverUrl: book.coverUrl,
      isHeldCopy,
    });
  };

  const handleBorrowConfirm = async () => {
    if (!borrowTarget) return;
    setFeedback(null);
    setBorrowBusy(true);
    try {
      const res = await apiRequest<{ dueAt: string; availableCopies: number }>(
        `/books/${borrowTarget.id}/borrow`,
        { method: 'POST' },
      );
      const dueStr = new Date(res.data.dueAt).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      setFeedback({
        tone: 'success',
        text: `Borrowed "${borrowTarget.title}". Due back ${dueStr}.`,
      });
      setBorrowTarget(null);
      invalidateCatalogData();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to borrow this book.',
      });
      setBorrowTarget(null);
    } finally {
      setBorrowBusy(false);
    }
  };

  const handleReserveClick = async (book: CatalogBook) => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/books/${book.id}`)}`);
      return;
    }
    setFeedback(null);
    setReserveBusyId(book.id);
    try {
      const res = await apiRequest<{ queuePosition: number; peopleAhead: number }>(
        '/reservations',
        {
          method: 'POST',
          body: JSON.stringify({ bookId: book.id }),
        },
      );
      const ahead = res.data.peopleAhead;
      setFeedback({
        tone: 'success',
        text:
          ahead === 0
            ? `Reserved "${book.title}". You are next in line when a copy returns.`
            : `Reserved "${book.title}". You are #${res.data.queuePosition} in the queue.`,
      });
      invalidateCatalogData();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to place reservation.',
      });
    } finally {
      setReserveBusyId(null);
    }
  };

  const getPageNumbers = (current: number, total: number): Array<number | 'ellipsis'> => {
    if (total <= 7) {
      return Array.from({ length: total }, (_, idx) => idx + 1);
    }
    const items: Array<number | 'ellipsis'> = [1];
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    if (start > 2) items.push('ellipsis');
    for (let p = start; p <= end; p += 1) items.push(p);
    if (end < total - 1) items.push('ellipsis');
    items.push(total);
    return items;
  };

  const clearAll = () => {
    setQInput('');
    router.push('/catalog');
    setDrawerOpen(false);
  };

  const filterControls = (
    <div className="space-y-5">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <span className="font-display text-lg font-bold text-ink">Filters</span>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearAll}
            className="text-sm font-semibold text-accent hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      <div>
        <label htmlFor="filter-availability" className="block text-sm font-semibold text-ink">
          Availability
        </label>
        <select
          id="filter-availability"
          value={available}
          onChange={(e) => updateParams({ available: e.target.value || null })}
          className="mt-1.5 min-h-[44px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
        >
          <option value="">All holdings</option>
          <option value="true">Available on shelf</option>
          <option value="false">Checked out or waitlist</option>
        </select>
      </div>

      <div>
        <label htmlFor="filter-category" className="block text-sm font-semibold text-ink">
          Subject
        </label>
        <select
          id="filter-category"
          value={category}
          onChange={(e) => updateParams({ category: e.target.value || null })}
          className="mt-1.5 min-h-[44px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
        >
          <option value="">All categories</option>
          {(meta?.categories ?? []).map((cat) => (
            <option key={cat.id} value={cat.name}>
              {cat.parentName ? `${cat.parentName} / ${cat.name}` : cat.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="filter-language" className="block text-sm font-semibold text-ink">
          Language
        </label>
        <select
          id="filter-language"
          value={language}
          onChange={(e) => updateParams({ language: e.target.value || null })}
          className="mt-1.5 min-h-[44px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
        >
          <option value="">All languages</option>
          {(meta?.languages ?? []).map((lang) => (
            <option key={lang} value={lang}>
              {lang}
            </option>
          ))}
        </select>
      </div>

      <div>
        <span className="block text-sm font-semibold text-ink">Publication year</span>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <input
            type="number"
            aria-label="Published from year"
            placeholder="From"
            value={yearFrom}
            onChange={(e) => updateParams({ yearFrom: e.target.value || null })}
            className="min-h-[44px] w-full rounded-md border border-line-strong bg-bg px-3 text-sm text-ink placeholder:text-ink-muted"
          />
          <input
            type="number"
            aria-label="Published to year"
            placeholder="To"
            value={yearTo}
            onChange={(e) => updateParams({ yearTo: e.target.value || null })}
            className="min-h-[44px] w-full rounded-md border border-line-strong bg-bg px-3 text-sm text-ink placeholder:text-ink-muted"
          />
        </div>
      </div>

      <div>
        <label htmlFor="filter-sort" className="block text-sm font-semibold text-ink">
          Sort by
        </label>
        <select
          id="filter-sort"
          value={sort}
          onChange={(e) => updateParams({ sort: e.target.value })}
          className="mt-1.5 min-h-[44px] w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink"
        >
          <option value="title_asc">Title (A to Z)</option>
          <option value="title_desc">Title (Z to A)</option>
          <option value="year_desc">Publication year (newest)</option>
          <option value="year_asc">Publication year (oldest)</option>
          <option value="newest">Recently cataloged</option>
        </select>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Library Catalog
          </h1>
          <p className="mt-1 text-sm text-ink-muted num-tabular">
            {pagination
              ? (() => {
                  if (pagination.total === 0) return 'Showing 0 titles';
                  const start = (pagination.page - 1) * pagination.limit + 1;
                  const end = start + books.length - 1;
                  return `Showing ${start.toLocaleString()}–${end.toLocaleString()} of ${pagination.total.toLocaleString()} ${pagination.total === 1 ? 'title' : 'titles'}`;
                })()
              : 'Browse titles, authors, ISBNs, and shelf availability.'}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:flex-row md:max-w-lg">
          <BookSearchAutocomplete
            id="catalog-search-input"
            value={qInput}
            onChange={setQInput}
            onSubmitSearch={handleSearchSubmit}
            placeholder="Title, author, ISBN, or subject"
            variant="compact"
            className="flex-1"
          />

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface/60 px-4 text-sm font-semibold text-ink hover:bg-surface lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" weight="regular" aria-hidden="true" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>
        </div>
      </div>

      {/* Mobile filter drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Catalog filters"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/50"
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col overflow-y-auto bg-bg p-5 shadow-pop">
            <div className="mb-4 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close filters"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line-strong text-ink hover:bg-surface"
              >
                <X className="h-5 w-5" weight="regular" aria-hidden="true" />
              </button>
            </div>
            {filterControls}
            <div className="mt-6 pt-4 border-t border-line">
              <Button type="button" className="w-full" onClick={() => setDrawerOpen(false)}>
                Show results
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Desktop left filter rail */}
        <aside aria-label="Catalog filters" className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-24 pr-4">{filterControls}</div>
        </aside>

        {/* Right book grid */}
        <section aria-label="Catalog results" className="space-y-6 lg:col-span-9">
          {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

          {isLoading ? (
            <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="space-y-3">
                  <SkeletonBlock className="aspect-[2/3] w-full rounded-sm" />
                  <SkeletonBlock className="h-5 w-4/5" />
                  <SkeletonBlock className="h-4 w-1/2" />
                  <SkeletonBlock className="h-5 w-1/3" />
                </div>
              ))}
            </div>
          ) : isError ? (
            <Alert tone="error" title="Could not load the catalog">
              {error instanceof Error ? error.message : 'Check your connection and try again.'}
            </Alert>
          ) : books.length === 0 ? (
            <div className="border-y border-line py-12 text-center">
              <h2 className="font-display text-2xl font-bold text-ink">No matching titles found</h2>
              <p className="mt-2 text-sm text-ink-muted">
                Try broader search terms or clear one of the active filters.
              </p>
              <Button variant="outline" size="sm" className="mt-5" onClick={clearAll}>
                Reset filters
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                {books.map((book) => {
                  const authorNames = book.authors.map((a) => a.name);
                  const isAvailable = book.availableCopies > 0;
                  return (
                    <article key={book.id} className="flex flex-col">
                      <Link
                        href={`/books/${book.id}`}
                        className="group block overflow-hidden rounded-sm transition-transform duration-150 hover:-translate-y-1"
                      >
                        <BookCover
                          title={book.title}
                          authors={authorNames}
                          coverUrl={book.coverUrl}
                          size="grid"
                        />
                      </Link>

                      <div className="mt-3 flex flex-1 flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <StatusChip
                            tone={isAvailable ? 'available' : 'dueSoon'}
                            label={
                              isAvailable
                                ? `${book.availableCopies} available`
                                : 'All copies out'
                            }
                          />
                          {book.shelfLocation && (
                            <span className="text-xs font-medium text-ink-muted num-tabular">
                              {book.shelfLocation}
                            </span>
                          )}
                        </div>

                        <Link
                          href={`/books/${book.id}`}
                          className="font-display text-lg font-bold leading-snug text-ink hover:text-primary hover:underline"
                        >
                          {book.title}
                        </Link>
                        <p className="text-sm text-ink-muted">
                          {authorNames.join(', ') || 'Unknown author'}
                        </p>
                        <p className="mt-auto pt-1 text-xs text-ink-muted num-tabular">
                          {book.category.name}
                          {book.year ? ` · ${book.year}` : ''}
                          {!isAvailable && book.earliestReturnDate
                            ? ` · Back ${new Date(book.earliestReturnDate).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'short',
                              })}`
                            : ''}
                        </p>

                        <div className="pt-2">
                          {book.myActiveLoanId ? (
                            <Link
                              href="/my-books"
                              className="inline-flex min-h-[40px] w-full items-center justify-center rounded-md border border-ok-line bg-ok-bg px-3 text-sm font-semibold text-ok hover:bg-ok-bg/80"
                            >
                              Borrowed · View in My Books
                            </Link>
                          ) : book.myReservation?.status === 'ready' ? (
                            <Button
                              type="button"
                              size="sm"
                              className="w-full"
                              onClick={() => handleBorrowClick(book, true)}
                            >
                              Borrow held copy
                            </Button>
                          ) : book.myReservation?.status === 'waiting' ? (
                            <Link
                              href="/my-books?tab=reservations"
                              className="inline-flex min-h-[40px] w-full items-center justify-center rounded-md border border-warn-line bg-warn-bg px-3 text-sm font-semibold text-warn hover:bg-warn-bg/80"
                            >
                              Reserved · View queue
                            </Link>
                          ) : isAvailable ? (
                            <Button
                              type="button"
                              size="sm"
                              className="w-full"
                              onClick={() => handleBorrowClick(book)}
                            >
                              Borrow
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              isLoading={reserveBusyId === book.id}
                              className="w-full"
                              onClick={() => handleReserveClick(book)}
                            >
                              Reserve
                            </Button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {pagination && pagination.totalPages > 1 && (
                <nav
                  aria-label="Catalog pagination"
                  className="mt-10 flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between"
                >
                  <p className="text-sm text-ink-muted num-tabular">
                    Page {pagination.page.toLocaleString()} of {pagination.totalPages.toLocaleString()}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page <= 1}
                      onClick={() => updateParams({ page: String(pagination.page - 1) })}
                    >
                      <CaretLeft className="h-4 w-4" weight="bold" aria-hidden="true" />
                      Previous
                    </Button>
                    {getPageNumbers(pagination.page, pagination.totalPages).map((entry, idx) =>
                      entry === 'ellipsis' ? (
                        <span key={`e-${idx}`} className="px-2 text-sm text-ink-muted">
                          …
                        </span>
                      ) : (
                        <button
                          key={entry}
                          type="button"
                          aria-current={entry === pagination.page ? 'page' : undefined}
                          onClick={() => updateParams({ page: String(entry) })}
                          className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border px-3 text-sm font-semibold num-tabular transition-colors ${
                            entry === pagination.page
                              ? 'border-primary bg-primary text-primary-ink'
                              : 'border-line-strong bg-transparent text-ink hover:bg-surface'
                          }`}
                        >
                          {entry.toLocaleString()}
                        </button>
                      ),
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() => updateParams({ page: String(pagination.page + 1) })}
                    >
                      Next
                      <CaretRight className="h-4 w-4" weight="bold" aria-hidden="true" />
                    </Button>
                  </div>
                </nav>
              )}

              <p className="mt-8 border-t border-line pt-4 text-xs text-ink-muted">
                Extended catalog metadata sourced from{' '}
                <a
                  href="https://github.com/malcolmosh/goodbooks-10k"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline"
                >
                  goodbooks-10k-extended
                </a>{' '}
                (based on goodbooks-10k by Zygmunt Zając), licensed under{' '}
                <a
                  href="https://creativecommons.org/licenses/by-sa/4.0/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline"
                >
                  CC BY-SA 4.0
                </a>
                . Missing covers fall back to Open Library Covers or a reading-room placeholder.
              </p>
            </>
          )}
        </section>
      </div>

      <BorrowConfirmModal
        book={borrowTarget}
        busy={borrowBusy}
        onConfirm={handleBorrowConfirm}
        onClose={() => setBorrowTarget(null)}
      />
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-page px-4 py-10 md:px-8">
          <PageHeaderSkeleton />
        </div>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}
