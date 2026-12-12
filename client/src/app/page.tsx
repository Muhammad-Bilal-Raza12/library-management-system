'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, ArrowRight, Clock, BookMarked } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/components/providers';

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
    <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8 md:py-12">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left primary column: Catalog search & direct actions */}
        <section className="lg:col-span-8">
          <p className="font-mono text-xs uppercase tracking-wider text-brand-accent">
            Public Catalog &amp; Circulation
          </p>
          <h1 className="mt-2 font-serif text-2xl font-semibold text-ink-primary">
            Search the Alder &amp; Oak collection
          </h1>
          <p className="mt-3 max-w-2xl text-base text-ink-secondary">
            Look up titles, authors, ISBNs, or subjects to check live shelf availability, call
            numbers, and expected return dates across all stacks.
          </p>

          <form onSubmit={handleSearch} className="mt-6 flex flex-col gap-3 sm:flex-row">
            <label htmlFor="home-catalog-search" className="sr-only">
              Search by title, author, ISBN, or subject
            </label>
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                id="home-catalog-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Title, author, ISBN, or shelf subject (e.g. Kleppmann, Iqbal, 9780262046305)"
                className="min-h-[48px] w-full rounded-md border border-border-default bg-bg-surface pl-10 pr-4 text-base text-ink-primary placeholder:text-ink-muted focus:border-brand-primary focus:outline-none focus:shadow-focus"
              />
            </div>
            <Button type="submit" size="lg">
              Search Catalog
            </Button>
          </form>

          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-ink-muted">Browse by shelf:</span>
            {['Computer Science', 'World Literature', 'South Asian History', 'Physics & Astronomy'].map(
              (cat) => (
                <Link
                  key={cat}
                  href={`/catalog?category=${encodeURIComponent(cat)}`}
                  className="inline-flex min-h-[44px] items-center rounded-sm border border-border-subtle bg-bg-surface px-3 text-ink-primary hover:border-border-strong hover:bg-bg-subtle"
                >
                  {cat}
                </Link>
              ),
            )}
          </div>
        </section>

        {/* Right asymmetric utility column: Borrowing rules & direct role entry */}
        <aside className="space-y-6 lg:col-span-4 lg:border-l lg:border-border-subtle lg:pl-8">
          <div className="rounded-md border border-border-subtle bg-bg-surface p-5 shadow-card">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <Clock className="h-4 w-4 text-brand-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>Standard Borrowing Policy</span>
            </div>
            <dl className="mt-4 divide-y divide-border-subtle text-sm">
              <div className="flex justify-between py-2">
                <dt className="text-ink-secondary">Loan period</dt>
                <dd className="font-mono font-medium text-ink-primary">14 days</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-secondary">Active loan limit</dt>
                <dd className="font-mono font-medium text-ink-primary">5 items</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-secondary">Renewals allowed</dt>
                <dd className="font-mono font-medium text-ink-primary">2 per loan</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-secondary">Reservation hold window</dt>
                <dd className="font-mono font-medium text-ink-primary">3 days</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-ink-secondary">Overdue fine</dt>
                <dd className="font-mono font-medium text-ink-primary">$1.00 / day</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-md border border-border-subtle bg-bg-subtle p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <BookMarked
                className="h-4 w-4 text-brand-accent"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{user ? `Signed in as ${user.name}` : 'Member & Staff Access'}</span>
            </div>
            <p className="mt-2 text-sm text-ink-secondary">
              {user
                ? 'View your due dates, renew eligible items, or manage reservations from your account.'
                : 'Sign in with your library card to renew loans, place holds on checked-out titles, and check fine balances.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {user ? (
                <Link
                  href={
                    user.role === 'librarian' || user.role === 'admin' ? '/desk' : '/dashboard'
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-brand-primary px-4 text-sm font-medium text-ink-inverse hover:bg-brand-primaryHover"
                >
                  <span>
                    {user.role === 'librarian' || user.role === 'admin'
                      ? 'Open Circulation Desk'
                      : 'View My Loans'}
                  </span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="inline-flex min-h-[44px] items-center rounded-md bg-brand-primary px-4 text-sm font-medium text-ink-inverse hover:bg-brand-primaryHover"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    className="inline-flex min-h-[44px] items-center rounded-md border border-border-default bg-bg-surface px-4 text-sm font-medium text-ink-primary hover:bg-bg-muted"
                  >
                    Register for a card
                  </Link>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
