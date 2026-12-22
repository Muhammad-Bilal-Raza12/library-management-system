'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from '@phosphor-icons/react';
import { BookCover } from '@/components/ui/BookCover';

export interface ArrivalBook {
  id: string;
  title: string;
  coverUrl: string | null;
  authors: Array<{ id: string; name: string }>;
  category: { id: string; name: string };
  availableCopies: number;
  totalCopies: number;
}

function TiltBookCard({ book }: { book: ArrivalBook }) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const isAvailable = book.availableCopies > 0;
  const authorNames = book.authors.map((a) => a.name);

  const onMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 12, ry: px * 14 });
  };

  const reset = () => setTilt({ rx: 0, ry: 0 });

  return (
    <Link
      href={`/books/${book.id}`}
      onPointerMove={onMove}
      onPointerLeave={reset}
      onBlur={reset}
      className="group snap-start flex w-[228px] shrink-0 flex-col no-underline sm:w-[252px]"
      style={{ perspective: '900px' }}
    >
      <div
        className="w-full transition-transform duration-200 ease-out will-change-transform"
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
      >
        <BookCover
          title={book.title}
          authors={authorNames}
          coverUrl={book.coverUrl}
          size="rail"
        />
      </div>

      <div className="mt-4 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="truncate text-ink-muted">{book.category.name}</span>
          <span className={isAvailable ? 'shrink-0 text-accent' : 'shrink-0 text-primary'}>
            {isAvailable ? `${book.availableCopies} ready` : 'Waitlist'}
          </span>
        </div>
        <h3 className="line-clamp-2 font-display text-lg font-bold leading-snug text-ink transition-colors group-hover:text-primary">
          {book.title}
        </h3>
        <p className="truncate text-sm text-ink-muted">
          {authorNames.join(', ') || 'Unknown author'}
        </p>
      </div>
    </Link>
  );
}

export function NewArrivalsRow({
  books,
  isLoading,
}: {
  books: ArrivalBook[];
  isLoading: boolean;
}) {
  const railRef = useRef<HTMLDivElement>(null);

  const scrollRail = (dir: -1 | 1) => {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * 560, behavior: 'smooth' });
  };

  return (
    <section
      aria-label="New arrivals"
      className="relative w-full bg-bg py-16 sm:py-24"
    >
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-primary">Fresh on the shelves</p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
              New arrivals
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/catalog?sort=newest"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
            >
              View all newest
              <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
            </Link>
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scrollRail(-1)}
                aria-label="Scroll new arrivals left"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line-strong bg-surface text-ink transition-colors hover:border-primary hover:text-primary"
              >
                <ArrowLeft className="h-4 w-4" weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollRail(1)}
                aria-label="Scroll new arrivals right"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line-strong bg-surface text-ink transition-colors hover:border-primary hover:text-primary"
              >
                <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div
          className="no-scrollbar mt-10 flex gap-6 overflow-x-auto px-4 sm:px-6 lg:px-[max(2rem,calc((100vw-1360px)/2+2rem))]"
          aria-busy="true"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="w-[228px] shrink-0 space-y-3 sm:w-[252px]">
              <div className="aspect-[2/3] w-full rounded-sm bg-surface skeleton-bar" />
              <div className="h-4 w-1/2 rounded-sm bg-surface skeleton-bar" />
              <div className="h-5 w-4/5 rounded-sm bg-surface skeleton-bar" />
            </div>
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="mx-auto mt-10 max-w-page px-4 sm:px-6 lg:px-8">
          <div className="border-y border-line py-10 text-center">
            <p className="text-base text-ink-muted">
              New arrivals are unavailable right now. Browse the full catalog to see all holdings.
            </p>
            <Link
              href="/catalog"
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line-strong px-5 text-sm font-semibold text-ink hover:bg-surface"
            >
              Open catalog
            </Link>
          </div>
        </div>
      ) : (
        <div
          ref={railRef}
          className="no-scrollbar mt-10 flex gap-6 overflow-x-auto snap-x px-4 pb-4 sm:px-6 lg:px-[max(2rem,calc((100vw-1360px)/2+2rem))]"
        >
          {books.map((book) => (
            <TiltBookCard key={book.id} book={book} />
          ))}
        </div>
      )}
    </section>
  );
}
