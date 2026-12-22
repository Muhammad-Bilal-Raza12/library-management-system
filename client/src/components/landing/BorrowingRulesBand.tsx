'use client';

import React from 'react';
import { motion } from 'motion/react';

const RULES = [
  { value: '14 days', label: 'Standard loan period', note: 'Time to enjoy every volume before return day.', accent: 'text-primary' },
  { value: '5 items', label: 'Active loan limit', note: 'Books you can keep checked out at one time.', accent: 'text-accent' },
  { value: '2 renewals', label: 'Per borrowed item', note: 'Extend online when no waitlist hold is queued.', accent: 'text-ink' },
  { value: '3 days', label: 'Reservation hold window', note: 'Time to collect a ready copy from the desk.', accent: 'text-coral' },
  { value: '$1.00 / day', label: 'Overdue fine rate', note: 'Borrowing pauses while unpaid fines exceed $10.00.', accent: 'text-primary' },
];

export function BorrowingRulesBand() {
  return (
    <section
      aria-label="Borrowing rules"
      className="relative w-full bg-bg py-20 sm:py-28"
    >
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold text-coral">Clear, simple terms</p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
              Borrowing rules
            </h2>
          </div>
          <p className="max-w-md text-base text-ink-muted">
            Every library card carries the same straightforward lending policy.
          </p>
        </div>

        <div className="mt-14 divide-y divide-line border-y border-line">
          {RULES.map((rule, idx) => (
            <motion.div
              key={rule.label}
              initial={{ opacity: 0, x: idx % 2 === 0 ? -18 : 18 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 items-baseline gap-3 py-7 md:grid-cols-12 md:gap-8 md:py-9"
            >
              <p
                className={`font-display text-4xl font-bold leading-none tracking-tight num-tabular sm:text-5xl lg:text-6xl md:col-span-5 ${rule.accent}`}
              >
                {rule.value}
              </p>
              <p className="font-display text-xl font-semibold text-ink sm:text-2xl md:col-span-3">
                {rule.label}
              </p>
              <p className="text-base text-ink-muted md:col-span-4 md:text-right">
                {rule.note}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
