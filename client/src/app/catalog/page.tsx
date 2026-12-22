'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Books,
  CaretLeft,
  CaretRight,
  MagnifyingGlass,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import { apiRequest } from '@/lib/api';
import { BookCover } from '@/components/ui/BookCover';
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

  const hasActiveFilters = Boolean(q || category || available || language || yearFrom || yearTo);

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-col gap-4 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="heading-3 text-txt-primary">Library Catalog</h1>
          <p className="mt-1 body-6 text-txt-secondary">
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
            <MagnifyingGlass
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ico-subtle"
              weight="regular"
              aria-hidden="true"
            />
            <input
              id="catalog-search-input"
              type="search"
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Title, author, ISBN, or category"
              className="min-h-[44px] w-full rounded-lg border border-line-secondary bg-surface-primary pl-10 pr-3 body-6 text-txt-primary placeholder:text-txt-tertiary transition-[background-color,border-color,color] duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
            />
          </div>
          <Button type="submit" size="sm">
            Search
          </Button>
        </form>
      </div>

      <div className="divider-h" />

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sticky filter rail */}
        <aside aria-label="Catalog filters" className="lg:col-span-3">
          <div className="surface-card sticky top-24 space-y-4 p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 title-4 text-txt-primary">
                <SlidersHorizontal className="h-4 w-4" weight="regular" aria-hidden="true" />
                Filters
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setQInput('');
                    router.push('/catalog');
                  }}
                  className="inline-flex min-h-[44px] items-center caption-3 text-txt-info hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="divider-h" />

            <div>
              <label htmlFor="filter-availability" className="block caption-3 uppercase text-txt-tertiary">
                Availability
              </label>
              <select
                id="filter-availability"
                value={available}
                onChange={(e) => updateParams({ available: e.target.value || null })}
                className="mt-2 min-h-[44px] w-full rounded-lg border border-line-secondary bg-surface-primary px-3 body-6 text-txt-primary transition-colors duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              >
                <option value="">All holdings</option>
                <option value="true">Available on shelf now</option>
                <option value="false">Checked out or waitlist</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-category" className="block caption-3 uppercase text-txt-tertiary">
                Subject and category
              </label>
              <select
                id="filter-category"
                value={category}
                onChange={(e) => updateParams({ category: e.target.value || null })}
                className="mt-2 min-h-[44px] w-full rounded-lg border border-line-secondary bg-surface-primary px-3 body-6 text-txt-primary transition-colors duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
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
              <label htmlFor="filter-language" className="block caption-3 uppercase text-txt-tertiary">
                Language
              </label>
              <select
                id="filter-language"
                value={language}
                onChange={(e) => updateParams({ language: e.target.value || null })}
                className="mt-2 min-h-[44px] w-full rounded-lg border border-line-secondary bg-surface-primary px-3 body-6 text-txt-primary transition-colors duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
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
              <span className="block caption-3 uppercase text-txt-tertiary">
                Publication year
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  aria-label="Published from year"
                  placeholder="From"
                  value={yearFrom}
                  onChange={(e) => updateParams({ yearFrom: e.target.value || null })}
                  className="min-h-[44px] w-full rounded-lg border border-line-secondary bg-surface-primary px-3 body-6 text-txt-primary placeholder:text-txt-tertiary transition-colors duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                />
                <input
                  type="number"
                  aria-label="Published to year"
                  placeholder="To"
                  value={yearTo}
                  onChange={(e) => updateParams({ yearTo: e.target.value || null })}
                  className="min-h-[44px] w-full rounded-lg border border-line-secondary bg-surface-primary px-3 body-6 text-txt-primary placeholder:text-txt-tertiary transition-colors duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                />
              </div>
            </div>

            <div>
              <label htmlFor="filter-sort" className="block caption-3 uppercase text-txt-tertiary">
                Sort by
              </label>
              <select
                id="filter-sort"
                value={sort}
                onChange={(e) => updateParams({ sort: e.target.value })}
                className="mt-2 min-h-[44px] w-full rounded-lg border border-line-secondary bg-surface-primary px-3 body-6 text-txt-primary transition-colors duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              >
                <option value="title_asc">Title (A to Z)</option>
                <option value="title_desc">Title (Z to A)</option>
                <option value="year_desc">Publication year (newest)</option>
                <option value="year_asc">Publication year (oldest)</option>
                <option value="newest">Recently cataloged</option>
              </select>
            </div>
          </div>
        </aside>

        {/* Results list */}
        <section aria-label="Catalog results" className="lg:col-span-9">
          {isLoading ? (
            <div className="surface-card overflow-hidden p-2" aria-busy="true" aria-label="Loading catalog results">
              {Array.from({ length: 6 }).map((_, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <div className="divider-h" />}
                  <div className="flex gap-4 p-4">
                    <SkeletonBlock className="h-24 w-16 shrink-0 rounded-lg" />
                    <div className="flex-1 space-y-3 py-1">
                      <SkeletonBlock className="h-6 w-2/3" />
                      <SkeletonBlock className="h-4 w-1/3" />
                      <SkeletonBlock className="h-4 w-1/2" />
                    </div>
                  </div>
                </React.Fragment>
              ))}
            </div>
          ) : isError ? (
            <Alert tone="error" title="Could not load the catalog">
              {error instanceof Error ? error.message : 'Check your connection and try again.'}
            </Alert>
          ) : books.length === 0 ? (
            <div className="surface-card flex flex-col items-start gap-3 p-8">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface-secondary text-ico-subtle">
                <Books className="h-5 w-5" weight="regular" aria-hidden="true" />
              </span>
              <h2 className="heading-6 text-txt-primary">No matching titles found</h2>
              <p className="body-6 text-txt-secondary">
                Try broadening your search terms or clearing one of the active filters.
              </p>
              <Button
                variant="tertiary"
                size="sm"
                className="mt-2"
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
              <div className="surface-card overflow-hidden p-2">
                {books.map((book, idx) => {
                  const authorNames = book.authors.map((a) => a.name);
                  const isAvailable = book.availableCopies > 0;
                  return (
                    <React.Fragment key={book.id}>
                      {idx > 0 && <div className="divider-h my-1" />}
                      <article className="flex flex-col gap-4 rounded-lg p-3 transition-colors duration-300 ease-curve hover:bg-surface-primary-hover sm:flex-row sm:items-start">
                        <Link
                          href={`/books/${book.id}`}
                          className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                        >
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
                              className="title-2 text-txt-primary transition-colors duration-300 ease-curve hover:text-txt-info hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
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

                          <p className="mt-1 body-6 text-txt-secondary">
                            {authorNames.join(', ') || 'Unknown author'}
                          </p>

                          <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 caption-5 text-txt-tertiary">
                            <div>
                              <dt className="sr-only">Category</dt>
                              <dd className="caption-4 text-txt-secondary">{book.category.name}</dd>
                            </div>
                            {book.year && (
                              <div>
                                <dt className="sr-only">Year</dt>
                                <dd className="data-mono">{book.year}</dd>
                              </div>
                            )}
                            <div>
                              <dt className="sr-only">Language</dt>
                              <dd>{book.language}</dd>
                            </div>
                            <div>
                              <dt className="inline">ISBN </dt>
                              <dd className="inline data-mono">{book.isbn}</dd>
                            </div>
                            {book.shelfLocation && (
                              <div>
                                <dt className="inline">Shelf </dt>
                                <dd className="inline data-mono text-txt-primary">
                                  {book.shelfLocation}
                                </dd>
                              </div>
                            )}
                          </dl>

                          {!isAvailable && book.earliestReturnDate && (
                            <p className="mt-2 caption-4 text-txt-warning">
                              Earliest expected return{' '}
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
                    </React.Fragment>
                  );
                })}
              </div>

              {pagination && pagination.totalPages > 1 && (
                <nav
                  aria-label="Catalog pagination"
                  className="mt-6 flex flex-wrap items-center justify-between gap-4"
                >
                  <p className="body-6 text-txt-secondary data-mono">
                    Page {pagination.page} of {pagination.totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="tertiary"
                      size="sm"
                      disabled={pagination.page <= 1}
                      onClick={() => updateParams({ page: String(pagination.page - 1) })}
                    >
                      <CaretLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
                      Previous
                    </Button>
                    <Button
                      variant="tertiary"
                      size="sm"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() => updateParams({ page: String(pagination.page + 1) })}
                    >
                      Next
                      <CaretRight className="h-4 w-4" weight="regular" aria-hidden="true" />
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
        <div className="mx-auto max-w-page px-4 py-10 md:px-8">
          <PageHeaderSkeleton />
        </div>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}
