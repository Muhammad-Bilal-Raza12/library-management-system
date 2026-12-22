import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Terms of Use — Alder & Oak Municipal Library',
  description: 'Lending policies, account rules, and catalog attribution for Alder & Oak Library.',
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 md:px-8">
      <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
        Terms of Use
      </h1>
      <p className="mt-2 text-sm text-ink-muted">Last updated: December 22, 2026</p>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-ink-muted">
        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Library accounts</h2>
          <p>
            Members must verify their email address (or sign in with a verified Google account) to
            borrow or reserve books. Keep your sign-in credentials confidential and notify the
            circulation desk if you suspect unauthorized access.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Lending rules</h2>
          <ul className="list-disc space-y-1 pl-6">
            <li>Standard loan period: 14 days.</li>
            <li>Maximum active loans: 5 books per account.</li>
            <li>Renewals: up to 2 renewals per loan when not overdue and no waitlist exists.</li>
            <li>Reservation holds: held for 3 days once a copy returns.</li>
            <li>Overdue fines: $1.00 per day; borrowing pauses while unpaid fines exceed $10.00.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Catalog data attribution</h2>
          <p>
            Extended book metadata in this catalog is adapted from{' '}
            <a
              href="https://github.com/malcolmosh/goodbooks-10k"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              goodbooks-10k-extended
            </a>{' '}
            (based on goodbooks-10k by Zygmunt Zając), licensed under{' '}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)
            </a>
            . Fallback cover images may be served via Open Library Covers.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Changes &amp; privacy</h2>
          <p>
            Lending terms may be updated by library administrators as collection policy evolves.
            See our{' '}
            <Link href="/privacy" className="font-semibold text-accent hover:underline">
              Privacy Policy
            </Link>{' '}
            for details on how account data is handled.
          </p>
        </section>
      </div>
    </div>
  );
}
