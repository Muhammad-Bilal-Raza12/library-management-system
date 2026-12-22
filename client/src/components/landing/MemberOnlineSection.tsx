'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowRight, ArrowsClockwise, BookmarkSimple, CalendarCheck } from '@phosphor-icons/react';

const FEATURES = [
  {
    href: '/dashboard',
    icon: ArrowsClockwise,
    title: 'Renew loans in one tap',
    body: 'See every active loan, check remaining renewals, and extend due dates online before a book goes overdue.',
    linkLabel: 'Open my loans',
    color: 'text-primary',
    border: 'border-primary/40',
  },
  {
    href: '/reservations',
    icon: BookmarkSimple,
    title: 'Reserve popular titles',
    body: 'Join the waitlist when every copy is checked out and track your pickup window as soon as a copy returns.',
    linkLabel: 'View reservations',
    color: 'text-accent',
    border: 'border-accent/40',
  },
  {
    href: '/fines',
    icon: CalendarCheck,
    title: 'Check fines and due dates',
    body: 'Stay ahead of upcoming due dates, review unpaid balances clearly, and keep borrowing privileges active.',
    linkLabel: 'Check fines',
    color: 'text-coral',
    border: 'border-coral/40',
  },
];

export function MemberOnlineSection() {
  return (
    <section
      aria-label="What members can do online"
      className="relative w-full bg-surface py-20 sm:py-28"
    >
      <div className="teal-glow pointer-events-none absolute -right-24 top-16 h-96 w-96 opacity-70" aria-hidden="true" />

      <div className="relative mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <p className="text-sm font-semibold text-accent">Your account online</p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
              Manage your reading life without waiting in line
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-ink-muted">
              Once you hold a library card, your member portal keeps due dates, holds, renewals, and
              fines together in one calm space.
            </p>
            <Link
              href="/register"
              className="mt-8 inline-flex min-h-[48px] items-center gap-2 rounded-md bg-primary px-6 text-base font-semibold text-primary-ink transition-colors hover:bg-primary-hover"
            >
              Get a library card
              <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
            </Link>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.div
                  key={feat.title}
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.45, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className={`border-l-2 bg-bg/60 px-6 py-7 transition-colors hover:bg-bg ${feat.border} ${
                    idx === 1 ? 'lg:ml-8' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <Icon className={`h-7 w-7 shrink-0 ${feat.color}`} weight="duotone" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-2xl font-bold text-ink">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-base leading-relaxed text-ink-muted">{feat.body}</p>
                  <Link
                    href={feat.href}
                    className={`mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold hover:underline ${feat.color}`}
                  >
                    {feat.linkLabel}
                    <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
