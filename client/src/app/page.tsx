'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { apiRequest } from '@/lib/api';
import { LivingBookshelf, ShelfBook, ShelfCategory } from '@/components/ui/LivingBookshelf';

const FALLBACK_CATEGORIES: ShelfCategory[] = [
  { name: 'Computer Science' },
  { name: 'Literature' },
  { name: 'History' },
  { name: 'Science' },
  { name: 'Philosophy & Economics' },
  { name: 'Software Engineering' },
  { name: 'World Literature' },
  { name: 'Physics & Astronomy' },
];

const LABEL_SWATCHES = [
  { bg: 'var(--book-1)', fg: 'var(--book-ink-1)' },
  { bg: 'var(--book-2)', fg: 'var(--book-ink-2)' },
  { bg: 'var(--book-3)', fg: 'var(--book-ink-3)' },
  { bg: 'var(--book-4)', fg: 'var(--book-ink-4)' },
];

export default function HomePage() {
  const router = useRouter();
  const [query, setQuery] = useState('');

  const { data: booksRes, isLoading: booksLoading } = useQuery({
    queryKey: ['home', 'shelf-books'],
    queryFn: () => apiRequest<ShelfBook[]>('/books?limit=24&sort=newest'),
    retry: 1,
    staleTime: 60_000,
  });

  const { data: meta } = useQuery({
    queryKey: ['catalog', 'meta'],
    queryFn: async () =>
      (await apiRequest<{ categories: Array<{ id: string; name: string; parentName: string | null; bookCount: number }> }>('/books/meta')).data,
    retry: 1,
    staleTime: 5 * 60_000,
  });

  const books = booksRes?.data ?? [];
  const shelfCategories: ShelfCategory[] =
    meta?.categories && meta.categories.length > 0
      ? meta.categories
          .filter((c) => c.bookCount > 0)
          .slice(0, 8)
          .map((c) => ({ name: c.name, bookCount: c.bookCount }))
      : FALLBACK_CATEGORIES;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/catalog?q=${encodeURIComponent(trimmed)}` : '/catalog');
  };

  return (
    <div className="w-full">
      {/* Headline and wide search bar */}
      <section className="mx-auto max-w-page px-4 pt-12 pb-6 md:px-8 md:pt-16 md:pb-8">
        <h1 className="font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl md:text-6xl">
          Find your next book
        </h1>

        <form onSubmit={handleSearch} className="mt-6 w-full max-w-3xl">
          <label htmlFor="home-catalog-search" className="sr-only">
            Title, author or ISBN
          </label>
          <div className="relative flex w-full items-center">
            <MagnifyingGlass
              className="pointer-events-none absolute left-4 h-5 w-5 text-ink-muted"
              weight="regular"
              aria-hidden="true"
            />
            <input
              id="home-catalog-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Title, author or ISBN"
              className="h-14 w-full rounded-md border border-line-strong bg-bg pl-12 pr-28 text-base text-ink placeholder:text-ink-muted transition-colors duration-150 hover:border-ink focus-visible:border-primary sm:text-lg"
            />
            <button
              type="submit"
              className="absolute right-1.5 inline-flex h-11 items-center justify-center rounded-sm bg-primary px-5 text-sm font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover"
            >
              Search
            </button>
          </div>
        </form>
      </section>

      {/* Signature living bookshelf */}
      <LivingBookshelf
        books={books}
        categories={shelfCategories}
        isLoading={booksLoading}
      />

      {/* Categories as large coloured shelf labels */}
      <section
        aria-label="Browse by category"
        className="mx-auto max-w-page px-4 pt-14 pb-8 md:px-8"
      >
        <h2 className="font-display text-2xl font-bold tracking-tight text-ink md:text-3xl">
          Browse by shelf
        </h2>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {shelfCategories.map((cat, idx) => {
            const swatch = LABEL_SWATCHES[idx % LABEL_SWATCHES.length];
            return (
              <Link
                key={cat.name}
                href={`/catalog?category=${encodeURIComponent(cat.name)}`}
                style={{ backgroundColor: swatch.bg, color: swatch.fg }}
                className="group relative flex min-h-[84px] flex-col justify-between rounded-sm px-5 py-4 no-underline transition-transform duration-150 hover:-translate-y-0.5"
              >
                <span className="font-display text-xl font-bold leading-snug">
                  {cat.name}
                </span>
                {typeof cat.bookCount === 'number' && (
                  <span className="mt-2 text-sm font-semibold opacity-90 num-tabular">
                    {cat.bookCount} {cat.bookCount === 1 ? 'title' : 'titles'}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/15"
                />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
