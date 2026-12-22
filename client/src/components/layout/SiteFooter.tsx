import React from 'react';
import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="relative w-full border-t border-line bg-bg-deep text-ink">
      <div className="mx-auto max-w-page px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <Link href="/" className="inline-flex min-h-[44px] items-center gap-3 text-ink no-underline">
              <span
                aria-hidden="true"
                className="inline-flex h-9 w-9 shrink-0 items-end justify-center gap-0.5 rounded-sm border border-line bg-surface p-1.5"
              >
                <span className="h-4 w-1 rounded-[1px] bg-coral" />
                <span className="h-5 w-1.5 rounded-[1px] bg-primary" />
                <span className="h-3.5 w-1 rounded-[1px] bg-accent" />
              </span>
              <span className="font-display text-xl font-bold tracking-tight text-ink">
                Alder &amp; Oak Municipal Library
              </span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-ink-muted">
              A quiet municipal reading room and lending collection for curious readers, students,
              and researchers.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div className="space-y-3">
              <h2 className="font-display text-base font-semibold text-ink">Explore</h2>
              <ul className="space-y-1 text-sm text-ink-muted">
                <li>
                  <Link href="/" className="inline-flex min-h-[40px] items-center hover:text-primary">
                    Reading room
                  </Link>
                </li>
                <li>
                  <Link href="/catalog" className="inline-flex min-h-[40px] items-center hover:text-primary">
                    Catalog
                  </Link>
                </li>
                <li>
                  <Link
                    href="/catalog?available=true"
                    className="inline-flex min-h-[40px] items-center hover:text-primary"
                  >
                    Available now
                  </Link>
                </li>
                <li>
                  <Link
                    href="/catalog?sort=newest"
                    className="inline-flex min-h-[40px] items-center hover:text-primary"
                  >
                    New arrivals
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h2 className="font-display text-base font-semibold text-ink">Members</h2>
              <ul className="space-y-1 text-sm text-ink-muted">
                <li>
                  <Link href="/register" className="inline-flex min-h-[40px] items-center hover:text-primary">
                    Get a library card
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="inline-flex min-h-[40px] items-center hover:text-primary">
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link href="/my-books" className="inline-flex min-h-[40px] items-center hover:text-primary">
                    My Books
                  </Link>
                </li>
                <li>
                  <Link href="/reservations" className="inline-flex min-h-[40px] items-center hover:text-primary">
                    Reservations
                  </Link>
                </li>
                <li>
                  <Link href="/fines" className="inline-flex min-h-[40px] items-center hover:text-primary">
                    Fines
                  </Link>
                </li>
              </ul>
            </div>

            <div className="col-span-2 space-y-3 sm:col-span-1">
              <h2 className="font-display text-base font-semibold text-ink">Visit</h2>
              <p className="text-sm font-medium text-ink">Main Branch Reading Room and Stacks</p>
              <p className="text-sm text-ink-muted num-tabular">
                Monday to Saturday
                <br />
                08:30 to 20:00
              </p>
              <p className="text-sm text-ink-muted">Closed Sundays and public holidays</p>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            Alder &amp; Oak Municipal Library · Catalog includes{' '}
            <a
              href="https://github.com/malcolmosh/goodbooks-10k"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              goodbooks-10k
            </a>{' '}
            (
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              CC BY-SA 4.0
            </a>
            )
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="hover:text-primary">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-primary">
              Terms of Use
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
