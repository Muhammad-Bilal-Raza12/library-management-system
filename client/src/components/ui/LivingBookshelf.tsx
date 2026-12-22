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

const HEIGHTS = [212, 248, 224, 268, 204, 256, 236, 276, 218, 244];
const WIDTHS = [44, 56, 40, 52, 60, 46, 50, 42, 58, 48];

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

function shortenTitle(title: string): string {
  return title.length > 34 ? `${title.slice(0, 32).trim()}…` : title;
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

  const activeBook = books.find((b) => b.id === activeBookId) ?? null;

  const handleBookClick = (book: ShelfBook, e: React.MouseEvent<HTMLAnchorElement>) => {
    // On touch/coarse pointers, first tap reveals details; second tap opens book.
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
        <div className="flex h-[300px] items-end gap-1.5 overflow-hidden px-4 md:px-8">
          {Array.from({ length: 24 }).map((_, idx) => (
            <div
              key={idx}
              style={{
                height: `${HEIGHTS[idx % HEIGHTS.length]}px`,
                width: `${WIDTHS[idx % WIDTHS.length]}px`,
              }}
              className="skeleton-bar shrink-0 rounded-t-sm bg-surface-2"
            />
          ))}
        </div>
        <div className="h-4 w-full bg-shelf-edge" />
      </div>
    );
  }

  // Fallback when API data fails or returns empty: one large spine per category. Never invent books.
  if (books.length === 0) {
    return (
      <section aria-label="Library categories shelf" className="w-full">
        <div className="no-scrollbar flex items-end gap-3 overflow-x-auto px-4 pt-8 md:flex-wrap md:justify-center md:px-8">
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
                className="book-spine flex w-16 shrink-0 flex-col items-center justify-between rounded-t-sm px-2 py-4 no-underline"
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
        <div className="h-4 w-full border-t border-shelf-edge bg-shelf" />
        <p className="mt-3 px-4 text-center text-sm text-ink-muted md:px-8">
          Select a shelf spine to browse that category in the catalog.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Books on the shelf" className="w-full">
      <div className="mx-auto max-w-page px-4 md:px-8">
        <div className="min-h-[84px] flex items-center">
          {activeBook ? (
            <div
              role="status"
              aria-live="polite"
              className="flex w-full flex-col gap-3 rounded-md border border-line bg-surface px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-bold text-ink">
                  {activeBook.title}
                </p>
                <p className="truncate text-sm text-ink-muted">
                  {activeBook.authors.map((a) => a.name).join(', ') || 'Unknown author'}
                  {activeBook.shelfLocation ? ` · Shelf ${activeBook.shelfLocation}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <span
                  className={`inline-flex items-center rounded-sm border px-2.5 py-1 text-xs font-semibold ${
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
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline dark:text-accent"
                >
                  Open book
                  <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-sm text-ink-muted">
              Hover, focus, or tap any spine to peek at the title, author, and availability.
            </p>
          )}
        </div>
      </div>

      {/* Full width physical bookshelf */}
      <div
        className="w-full"
        onMouseLeave={() => setActiveBookId(null)}
      >
        <div className="no-scrollbar flex items-end gap-1.5 overflow-x-auto px-4 pt-10 pb-0 snap-x md:px-8">
          <div className="mx-auto flex items-end gap-1.5">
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
                  className="book-spine snap-start relative flex shrink-0 flex-col items-center justify-between overflow-hidden rounded-t-[3px] px-1.5 py-3 no-underline"
                >
                  {/* Decorative horizontal bookcloth bands */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-2.5 h-[2px] bg-current opacity-25"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-11 h-[2px] bg-current opacity-25"
                  />

                  <span className="spine-text-vertical mt-1 line-clamp-1 max-h-[132px] overflow-hidden font-display text-xs font-bold leading-none">
                    {shortenTitle(book.title)}
                  </span>

                  <span className="flex flex-col items-center gap-1">
                    <span className="max-w-full truncate text-[10px] font-semibold opacity-90">
                      {lastWord(author).slice(0, 6)}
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
        {/* Solid shelf ledge */}
        <div aria-hidden="true" className="h-4 w-full border-t-2 border-shelf-edge bg-shelf" />
        <div aria-hidden="true" className="h-2 w-full bg-surface-2" />
      </div>
    </section>
  );
}
