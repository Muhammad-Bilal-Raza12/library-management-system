import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Privacy Policy — Alder & Oak Municipal Library',
  description: 'How Alder & Oak Municipal Library collects, stores, and protects account data.',
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 md:px-8">
      <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
        Privacy Policy
      </h1>
      <p className="mt-2 text-sm text-ink-muted">Last updated: December 22, 2026</p>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-ink-muted">
        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Information we collect</h2>
          <p>
            When you register for a library card or sign in with Google, we store your name, email
            address, membership card number, and optional phone number or mailing address. We also
            keep circulation records such as borrowed books, due dates, renewals, reservations,
            fines, and library notifications so your account works properly.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Google sign-in</h2>
          <p>
            If you choose &ldquo;Continue with Google&rdquo;, we request only basic OpenID Connect
            profile details (name, verified email address, and Google account identifier). We do not
            request access to your Gmail messages, Drive files, contacts, or calendar.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Security &amp; cookies</h2>
          <p>
            Passwords are hashed using Argon2id and verification codes are stored as keyed SHA-256
            hashes. We use strictly necessary <code>httpOnly</code> cookies to keep you signed in
            and protect against cross-site request forgery. We do not use advertising cookies or
            sell personal information.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Email communications</h2>
          <p>
            We send transactional emails for email verification codes, password reset links,
            overdue/due-soon reminders, and reservation hold notices.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-bold text-ink">Your choices</h2>
          <p>
            You can review and update your profile details on the{' '}
            <Link href="/profile" className="font-semibold text-accent hover:underline">
              Profile
            </Link>{' '}
            page, or ask the circulation desk to suspend or remove your account.
          </p>
        </section>
      </div>
    </div>
  );
}
