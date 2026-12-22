'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from '@phosphor-icons/react';

export interface ShelfBook {
  id: string;
  title: string;
  authors: Array<{ id: string; name: string }>;
  category: { id: string; name: string };
  shelfLocation: string | null;
  availableCopies: number;
  totalCopies: number;
}

export interface ShelfCategory {
  name: string;
  bookCount?: number;
}

const BOOK_PALETTE = [
  { bg: 'var(--book-1)', fg: 'var(--book-ink-1)' },
  { bg: 'var(--book-2)', fg: 'var(--book-ink-2)' },
  { bg: 'var(--book-3)', fg: 'var(--book-ink-3)' },
  { bg: 'var(--book-4)', fg: 'var(--book-ink-4)' },
];

const HEIGHTS = [264, 316, 280, 336, 254, 324, 294, 344, 272, 308];
const WIDTHS = [48, 62, 44, 58, 66, 50, 56, 46, 64, 52];

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

function shortenTitle(title: string): string {
  return title.length > 36 ? `${title.slice(0, 34).trim()}…` : title;
}

function lastWord(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1] ?? name;
}

interface LivingBookshelfProps {
  books: ShelfBook[];
  categories: ShelfCategory[];
  isLoading: boolean;
}

export function LivingBookshelf({ books, categories, isLoading }: LivingBookshelfProps) {
  const router = useRouter();
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [lastTappedId, setLastTappedId] = useState<string | null>(null);

  const activeBook = books.find((b) => b.id === activeBookId) ?? books[0] ?? null;
  const activeBookSelected = books.some((b) => b.id === activeBookId);

  const handleBookClick = (book: ShelfBook, e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: none)').matches &&
      lastTappedId !== book.id
    ) {
      e.preventDefault();
      setActiveBookId(book.id);
      setLastTappedId(book.id);
      return;
    }
    router.push(`/books/${book.id}`);
  };

  if (isLoading) {
    return (
      <div className="w-full" aria-busy="true" aria-label="Loading bookshelf">
        <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
          <div className="h-[88px] w-full rounded-md bg-surface/60 skeleton-bar" />
        </div>
        <div className="mt-6 flex h-[370px] items-end gap-2 overflow-hidden px-4 sm:px-6 lg:px-8">
          {Array.from({ length: 24 }).map((_, idx) => (
            <div
              key={idx}
              style={{
                height: `${HEIGHTS[idx % HEIGHTS.length]}px`,
                width: `${WIDTHS[idx % WIDTHS.length]}px`,
              }}
              className="skeleton-bar shrink-0 rounded-t-sm bg-surface"
            />
          ))}
        </div>
        <div className="h-5 w-full bg-shelf border-t-2 border-shelf-edge" />
      </div>
    );
  }

  // Fallback when API data fails or returns empty: one large spine per real category. Never invent books.
  if (books.length === 0) {
    return (
      <div className="w-full">
        <div className="no-scrollbar flex items-end gap-3 overflow-x-auto px-4 pt-10 sm:px-6 md:flex-wrap md:justify-center lg:px-8">
          {categories.map((cat, idx) => {
            const swatch = BOOK_PALETTE[idx % BOOK_PALETTE.length];
            const h = HEIGHTS[(idx * 3) % HEIGHTS.length];
            return (
              <Link
                key={cat.name}
                href={`/catalog?category=${encodeURIComponent(cat.name)}`}
                style={{
                  backgroundColor: swatch.bg,
                  color: swatch.fg,
                  height: `${h}px`,
                }}
                className="book-spine flex w-16 shrink-0 flex-col items-center justify-between rounded-t-sm px-2 py-5 no-underline"
              >
                <span className="spine-text-vertical font-display text-sm font-bold leading-tight">
                  {cat.name}
                </span>
                {typeof cat.bookCount === 'number' && (
                  <span className="text-xs font-semibold opacity-90 num-tabular">
                    {cat.bookCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
        <div className="h-5 w-full border-t-2 border-shelf-edge bg-shelf shadow-shelf" />
        <p className="mt-4 px-4 text-center text-sm text-ink-muted sm:px-6 lg:px-8">
          Select a shelf spine to browse that category in the catalog.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full">
      {/* Warm brass reading-room spotlight above shelf */}
      <div
        aria-hidden="true"
        className="lamp-glow pointer-events-none absolute inset-x-0 top-12 h-[340px] opacity-80"
      />

      {/* Brass preview plaque */}
      <div className="relative mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-[96px] items-center">
          {activeBook && (
            <div
              role="status"
              aria-live="polite"
              className="flex w-full flex-col gap-3 rounded-lg border border-line bg-surface/90 px-5 py-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-primary">
                  {activeBookSelected ? 'Selected volume' : 'Hover, focus, or tap any spine to peek'}
                </p>
                <p className="mt-0.5 truncate font-display text-xl font-bold text-ink">
                  {activeBook.title}
                </p>
                <p className="truncate text-sm text-ink-muted">
                  {activeBook.authors.map((a) => a.name).join(', ') || 'Unknown author'}
                  {activeBook.shelfLocation ? ` · Shelf ${activeBook.shelfLocation}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3 sm:gap-4">
                <span
                  className={`inline-flex items-center rounded-sm border px-3 py-1 text-xs font-semibold num-tabular ${
                    activeBook.availableCopies > 0
                      ? 'border-ok-line bg-ok-bg text-ok'
                      : 'border-warn-line bg-warn-bg text-warn'
                  }`}
                >
                  {activeBook.availableCopies > 0
                    ? `${activeBook.availableCopies} of ${activeBook.totalCopies} available`
                    : 'All copies out'}
                </span>
                <Link
                  href={`/books/${activeBook.id}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-primary/40 bg-primary-soft px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-ink"
                >
                  Open book
                  <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-width physical nocturnal bookshelf */}
      <div className="relative w-full" onMouseLeave={() => setActiveBookId(null)}>
        <div className="no-scrollbar flex items-end gap-2 overflow-x-auto px-4 pt-14 pb-0 snap-x sm:px-6 lg:px-8">
          <div className="mx-auto flex items-end gap-2">
            {books.map((book, idx) => {
              const seed = hashString(book.id + book.title);
              const swatch = BOOK_PALETTE[(idx + (seed % 3)) % BOOK_PALETTE.length];
              const height = HEIGHTS[(seed + idx) % HEIGHTS.length];
              const width = WIDTHS[(seed + idx * 2) % WIDTHS.length];
              const author = book.authors[0]?.name ?? '';
              const isActive = activeBookId === book.id;
              const isAvailable = book.availableCopies > 0;

              return (
                <Link
                  key={book.id}
                  href={`/books/${book.id}`}
                  data-active={isActive ? 'true' : 'false'}
                  onMouseEnter={() => setActiveBookId(book.id)}
                  onFocus={() => setActiveBookId(book.id)}
                  onClick={(e) => handleBookClick(book, e)}
                  aria-label={`${book.title} by ${author || 'Unknown author'}, ${
                    isAvailable
                      ? `${book.availableCopies} available`
                      : 'all copies checked out'
                  }`}
                  style={{
                    backgroundColor: swatch.bg,
                    color: swatch.fg,
                    height: `${height}px`,
                    width: `${width}px`,
                  }}
                  className="book-spine snap-start relative flex shrink-0 flex-col items-center justify-between overflow-hidden rounded-t-[4px] px-1.5 py-3.5 no-underline"
                >
                  {/* Decorative horizontal embossed bookcloth bands */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-3 h-[2px] bg-current opacity-25"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-5 h-px bg-current opacity-20"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-12 h-[2px] bg-current opacity-25"
                  />

                  <span className="spine-text-vertical mt-3 line-clamp-1 max-h-[180px] overflow-hidden font-display text-xs font-bold leading-none">
                    {shortenTitle(book.title)}
                  </span>

                  <span className="flex flex-col items-center gap-1.5">
                    <span className="max-w-full truncate text-[10px] font-semibold opacity-90">
                      {lastWord(author).slice(0, 7)}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full border border-current ${
                        isAvailable ? 'bg-current' : 'bg-transparent opacity-60'
                      }`}
                    />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Walnut shelf ledge with brass edge trim */}
        <div
          aria-hidden="true"
          className="h-5 w-full border-t-2 border-shelf-edge bg-shelf shadow-shelf"
        />
        <div aria-hidden="true" className="h-3 w-full bg-bg-deep" />
      </div>
    </div>
  );
}
