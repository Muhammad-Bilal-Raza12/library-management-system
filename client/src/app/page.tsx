'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookmarkSimple, Clock, MagnifyingGlass } from '@phosphor-icons/react';
import { Button } from '@/components/ui/Button';
import { Reveal } from '@/components/ui/Reveal';
import { useAuth } from '@/components/providers';

const QUICK_SHELVES = [
  'Computer Science',
  'World Literature',
  'South Asian History',
  'Physics & Astronomy',
];

const BORROWING_POLICY = [
  { label: 'Loan period', value: '14 days' },
  { label: 'Active loan limit', value: '5 items' },
  { label: 'Renewals allowed', value: '2 per loan' },
  { label: 'Reservation hold window', value: '3 days' },
  { label: 'Overdue fine', value: '$1.00 / day' },
];

export default function HomePage() {
  const router = useRouter();
  const { user } = useAuth();
  const [query, setQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/catalog?q=${encodeURIComponent(trimmed)}` : '/catalog');
  };

  return (
    <div className="mx-auto max-w-page px-4 py-10 md:px-8 md:py-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
        {/* Left primary column: Catalog search and direct actions */}
        <section className="lg:col-span-8">
          <h1 className="heading-1 hero-heading-gradient max-w-hero">
            Search the Alder &amp; Oak
            <br />
            library collection
          </h1>
          <p className="mt-4 max-w-hero body-3 text-txt-secondary">
            Look up titles, authors, ISBNs, or subjects to check live shelf availability, call
            numbers, and expected return dates across all stacks.
          </p>

          <form onSubmit={handleSearch} className="mt-8 flex max-w-hero flex-col gap-3 sm:flex-row">
            <label htmlFor="home-catalog-search" className="sr-only">
              Search by title, author, ISBN, or subject
            </label>
            <div className="relative flex-1">
              <MagnifyingGlass
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ico-subtle"
                weight="regular"
                aria-hidden="true"
              />
              <input
                id="home-catalog-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Title, author, ISBN, or subject (e.g. Kleppmann, Iqbal, 9780262046305)"
                className="min-h-[48px] w-full rounded-lg border border-line-secondary bg-surface-primary pl-10 pr-4 body-3 text-txt-primary placeholder:text-txt-tertiary transition-[background-color,border-color,color] duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              />
            </div>
            <Button type="submit" size="lg">
              Search Catalog
            </Button>
          </form>

          <div className="mt-8 flex flex-wrap items-center gap-2">
            <span className="mr-1 caption-1 text-txt-tertiary">Browse by shelf</span>
            {QUICK_SHELVES.map((cat) => (
              <Link
                key={cat}
                href={`/catalog?category=${encodeURIComponent(cat)}`}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-line-primary bg-surface-primary px-3 body-5 text-txt-primary transition-[background-color,border-color,transform] duration-300 ease-curve hover:border-line-secondary hover:bg-surface-secondary active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              >
                {cat}
              </Link>
            ))}
          </div>
        </section>

        {/* Right utility column: Borrowing rules and role entry */}
        <aside className="space-y-6 lg:col-span-4">
          <Reveal>
            <div className="surface-card p-6 shadow-card">
              <div className="flex items-center gap-2 title-3 text-txt-primary">
                <Clock className="h-5 w-5 text-ico-info" weight="regular" aria-hidden="true" />
                <h2>Standard borrowing policy</h2>
              </div>
              <dl className="mt-4">
                {BORROWING_POLICY.map((row, idx) => (
                  <React.Fragment key={row.label}>
                    {idx > 0 && <div className="divider-h" />}
                    <div className="flex items-center justify-between py-3 body-6">
                      <dt className="text-txt-secondary">{row.label}</dt>
                      <dd className="data-mono font-medium text-txt-primary">{row.value}</dd>
                    </div>
                  </React.Fragment>
                ))}
              </dl>
            </div>
          </Reveal>

          <Reveal delayMs={120}>
            <div className="rounded-2xl border border-line-primary bg-surface-secondary p-6">
              <div className="flex items-center gap-2 title-3 text-txt-primary">
                <BookmarkSimple
                  className="h-5 w-5 text-ico-accent"
                  weight="regular"
                  aria-hidden="true"
                />
                <h2>{user ? `Signed in as ${user.name}` : 'Member and staff access'}</h2>
              </div>
              <p className="mt-2 body-6 text-txt-secondary">
                {user
                  ? 'View your due dates, renew eligible items, or manage reservations from your account.'
                  : 'Sign in with your library card to renew loans, place holds on checked out titles, and check fine balances.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {user ? (
                  <Link
                    href={
                      user.role === 'librarian' || user.role === 'admin' ? '/desk' : '/dashboard'
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line-action-primary bg-action-primary px-3 py-2 button-md text-txt-on-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-primary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                  >
                    <span>
                      {user.role === 'librarian' || user.role === 'admin'
                        ? 'Open Circulation Desk'
                        : 'View My Loans'}
                    </span>
                    <ArrowRight className="h-4 w-4" weight="regular" aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/login"
                      className="inline-flex min-h-[44px] items-center rounded-lg border border-line-action-primary bg-action-primary px-3 py-2 button-md text-txt-on-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-primary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/register"
                      className="inline-flex min-h-[44px] items-center rounded-lg border border-line-secondary bg-action-tertiary px-3 py-2 button-md text-txt-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-tertiary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                    >
                      Register for a card
                    </Link>
                  </>
                )}
              </div>
            </div>
          </Reveal>
        </aside>
      </div>
    </div>
  );
}
