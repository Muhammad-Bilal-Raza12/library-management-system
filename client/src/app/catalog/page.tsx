'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { BookCover } from '@/components/ui/BookCover';
import { StatusChip } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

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
}

interface CatalogMeta {
  categories: Array<{ id: string; name: string; parentName: string | null; bookCount: number }>;
  languages: string[];
}

function CatalogContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [qInput, setQInput] = useState(searchParams.get('q') ?? '');
  const q = searchParams.get('q') ?? '';
  const category = searchParams.get('category') ?? '';
  const available = searchParams.get('available') ?? '';
  const language = searchParams.get('language') ?? '';
  const yearFrom = searchParams.get('yearFrom') ?? '';
  const yearTo = searchParams.get('yearTo') ?? '';
  const sort = searchParams.get('sort') ?? 'title_asc';
  const page = Number(searchParams.get('page') ?? '1') || 1;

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
    limit: '15',
  }).toString();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['catalog', 'books', queryString],
    queryFn: () => apiRequest<CatalogBook[]>(`/books?${queryString}`),
  });

  const books = data?.data ?? [];
  const pagination = data?.pagination;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ q: qInput.trim() || null });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
      <div className="flex flex-col gap-4 border-b border-border-subtle pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-serif text-xl font-semibold text-ink-primary">Library Catalog</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {pagination
              ? `Showing ${books.length} of ${pagination.total} cataloged ${pagination.total === 1 ? 'title' : 'titles'}.`
              : 'Search holdings by title, author, ISBN, or subject.'}
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex w-full gap-2 md:max-w-lg">
          <label htmlFor="catalog-search-input" className="sr-only">
            Search catalog
          </label>
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              id="catalog-search-input"
              type="search"
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Title, author, ISBN, or category"
              className="min-h-[44px] w-full rounded-md border border-border-default bg-bg-surface pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:shadow-focus"
            />
          </div>
          <Button type="submit" size="sm">
            Search
          </Button>
        </form>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sticky 260px side filter rail */}
        <aside aria-label="Catalog filters" className="lg:col-span-3">
          <div className="sticky top-20 space-y-5 rounded-md border border-border-subtle bg-bg-surface p-4">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-primary">
                <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Filters
              </span>
              {(q || category || available || language || yearFrom || yearTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setQInput('');
                    router.push('/catalog');
                  }}
                  className="text-xs font-medium text-brand-primary hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>

            <div>
              <label htmlFor="filter-availability" className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Availability
              </label>
              <select
                id="filter-availability"
                value={available}
                onChange={(e) => updateParams({ available: e.target.value || null })}
                className="mt-1.5 min-h-[44px] w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-ink-primary"
              >
                <option value="">All holdings</option>
                <option value="true">Available on shelf now</option>
                <option value="false">Checked out / Waitlist</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-category" className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Subject / Category
              </label>
              <select
                id="filter-category"
                value={category}
                onChange={(e) => updateParams({ category: e.target.value || null })}
                className="mt-1.5 min-h-[44px] w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-ink-primary"
              >
                <option value="">All categories</option>
                {(meta?.categories ?? []).map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.parentName ? `${cat.parentName} — ${cat.name}` : cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-language" className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Language
              </label>
              <select
                id="filter-language"
                value={language}
                onChange={(e) => updateParams({ language: e.target.value || null })}
                className="mt-1.5 min-h-[44px] w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-ink-primary"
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
              <span className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Publication Year
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  aria-label="Published from year"
                  placeholder="From"
                  value={yearFrom}
                  onChange={(e) => updateParams({ yearFrom: e.target.value || null })}
                  className="min-h-[44px] w-full rounded-md border border-border-default bg-bg-surface px-2.5 text-sm text-ink-primary"
                />
                <input
                  type="number"
                  aria-label="Published to year"
                  placeholder="To"
                  value={yearTo}
                  onChange={(e) => updateParams({ yearTo: e.target.value || null })}
                  className="min-h-[44px] w-full rounded-md border border-border-default bg-bg-surface px-2.5 text-sm text-ink-primary"
                />
              </div>
            </div>

            <div>
              <label htmlFor="filter-sort" className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Sort by
              </label>
              <select
                id="filter-sort"
                value={sort}
                onChange={(e) => updateParams({ sort: e.target.value })}
                className="mt-1.5 min-h-[44px] w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-ink-primary"
              >
                <option value="title_asc">Title (A–Z)</option>
                <option value="title_desc">Title (Z–A)</option>
                <option value="year_desc">Publication year (newest)</option>
                <option value="year_asc">Publication year (oldest)</option>
                <option value="newest">Recently cataloged</option>
              </select>
            </div>
          </div>
        </aside>

        {/* Dense scannable results list */}
        <section aria-label="Catalog results" className="lg:col-span-9">
          {isLoading ? (
            <div className="space-y-3" aria-busy="true">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex gap-4 rounded-md border border-border-subtle bg-bg-surface p-4"
                >
                  <div className="h-24 w-16 shrink-0 rounded-sm bg-bg-muted" />
                  <div className="flex-1 space-y-2.5">
                    <div className="h-5 w-2/3 rounded-sm bg-bg-muted" />
                    <div className="h-4 w-1/3 rounded-sm bg-bg-subtle" />
                    <div className="h-4 w-1/2 rounded-sm bg-bg-subtle" />
                  </div>
                </div>
              ))}
            </div>
          ) : isError ? (
            <Alert tone="error" title="Could not load the catalog">
              {error instanceof Error ? error.message : 'Please check your connection and retry.'}
            </Alert>
          ) : books.length === 0 ? (
            <div className="rounded-md border border-border-subtle bg-bg-surface p-8">
              <h2 className="font-serif text-lg font-semibold text-ink-primary">
                No matching titles found
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Try broadening your search terms or clearing one of the active filters.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setQInput('');
                  router.push('/catalog');
                }}
              >
                Reset catalog filters
              </Button>
            </div>
          ) : (
            <>
              <div className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-bg-surface">
                {books.map((book) => {
                  const authorNames = book.authors.map((a) => a.name);
                  const isAvailable = book.availableCopies > 0;
                  return (
                    <article
                      key={book.id}
                      className="flex flex-col gap-4 p-4 transition-colors duration-fast hover:bg-bg-subtle sm:flex-row sm:items-start"
                    >
                      <Link href={`/books/${book.id}`} className="shrink-0">
                        <BookCover
                          title={book.title}
                          authors={authorNames}
                          coverUrl={book.coverUrl}
                          size="sm"
                        />
                      </Link>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <Link
                            href={`/books/${book.id}`}
                            className="font-serif text-lg font-semibold text-ink-primary hover:text-brand-primary hover:underline"
                          >
                            {book.title}
                          </Link>
                          <StatusChip
                            tone={isAvailable ? 'available' : 'dueSoon'}
                            label={
                              isAvailable
                                ? `${book.availableCopies} of ${book.totalCopies} available`
                                : 'All copies out'
                            }
                          />
                        </div>

                        <p className="mt-1 text-sm text-ink-secondary">
                          {authorNames.join(', ') || 'Unknown author'}
                        </p>

                        <dl className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
                          <div>
                            <dt className="sr-only">Category</dt>
                            <dd className="font-medium text-ink-secondary">{book.category.name}</dd>
                          </div>
                          {book.year && (
                            <div>
                              <dt className="sr-only">Year</dt>
                              <dd>{book.year}</dd>
                            </div>
                          )}
                          <div>
                            <dt className="sr-only">Language</dt>
                            <dd>{book.language}</dd>
                          </div>
                          <div>
                            <dt className="inline">ISBN </dt>
                            <dd className="inline font-mono">{book.isbn}</dd>
                          </div>
                          {book.shelfLocation && (
                            <div>
                              <dt className="inline">Shelf </dt>
                              <dd className="inline font-mono text-ink-primary">
                                {book.shelfLocation}
                              </dd>
                            </div>
                          )}
                        </dl>

                        {!isAvailable && book.earliestReturnDate && (
                          <p className="mt-2 text-xs text-status-dueSoon-fg">
                            Earliest expected return:{' '}
                            {new Date(book.earliestReturnDate).toLocaleDateString('en-GB', {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short',
                            })}
                            {book.activeReservationsCount > 0
                              ? ` · ${book.activeReservationsCount} waiting in queue`
                              : ''}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {pagination && pagination.totalPages > 1 && (
                <nav
                  aria-label="Catalog pagination"
                  className="mt-6 flex items-center justify-between"
                >
                  <p className="text-sm text-ink-secondary">
                    Page {pagination.page} of {pagination.totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page <= 1}
                      onClick={() => updateParams({ page: String(pagination.page - 1) })}
                    >
                      <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() => updateParams({ page: String(pagination.page + 1) })}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </div>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
          <p className="text-sm text-ink-muted">Loading library catalog...</p>
        </div>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}
