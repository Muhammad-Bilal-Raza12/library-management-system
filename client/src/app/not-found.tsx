import React from 'react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-page flex-col items-start justify-center px-4 py-20 md:px-8">
      <div className="surface-card max-w-lg space-y-4 p-8">
        <p className="data-mono caption-3 uppercase text-txt-accent">Error 404</p>
        <h1 className="heading-3 text-txt-primary">This shelf is empty</h1>
        <p className="body-3 text-txt-secondary">
          The page you requested could not be found in the Alder &amp; Oak catalog. Return to the
          main catalog to search available holdings.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-line-action-primary bg-action-primary px-3 py-2 button-md text-txt-on-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-primary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
          >
            Go to home
          </Link>
          <Link
            href="/catalog"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-line-secondary bg-action-tertiary px-3 py-2 button-md text-txt-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-tertiary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
          >
            Browse catalog
          </Link>
        </div>
      </div>
    </div>
  );
}
