import React from 'react';
import Link from 'next/link';
import { BookSpineArt } from '@/components/ui/BookSpineArt';

export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-page grid-cols-1 items-center gap-10 px-4 py-12 md:px-8 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-6">
        <p className="text-sm font-semibold text-primary dark:text-accent">Error 404</p>
        <h1 className="font-display text-4xl font-bold tracking-tight text-ink">
          This shelf is empty
        </h1>
        <p className="max-w-md text-base text-ink-muted">
          The page you asked for could not be found in the Alder &amp; Oak catalog. Return home or
          search available books.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-md bg-primary px-5 py-2.5 text-base font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover"
          >
            Go home
          </Link>
          <Link
            href="/catalog"
            className="inline-flex min-h-[44px] items-center rounded-md border border-line-strong px-5 py-2.5 text-base font-semibold text-ink transition-colors duration-150 hover:bg-surface"
          >
            Browse catalog
          </Link>
        </div>
      </div>
      <div className="lg:col-span-6">
        <BookSpineArt />
      </div>
    </div>
  );
}
