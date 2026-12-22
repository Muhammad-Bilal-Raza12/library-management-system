'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowUpRight } from '@phosphor-icons/react';

export interface MosaicCategory {
  name: string;
  bookCount?: number;
}

const LAYOUT_SLOTS = [
  { span: 'sm:col-span-2 lg:col-span-6 lg:row-span-2', minH: 'min-h-[210px] lg:min-h-[360px]', bg: 'bg-primary', fg: 'text-primary-ink', muted: 'text-primary-ink/80', size: 'text-3xl sm:text-4xl lg:text-5xl' },
  { span: 'sm:col-span-1 lg:col-span-3', minH: 'min-h-[168px]', bg: 'bg-surface-2', fg: 'text-ink', muted: 'text-ink-muted', size: 'text-2xl' },
  { span: 'sm:col-span-1 lg:col-span-3', minH: 'min-h-[168px]', bg: 'bg-accent', fg: 'text-accent-ink', muted: 'text-accent-ink/80', size: 'text-2xl' },
  { span: 'sm:col-span-1 lg:col-span-3', minH: 'min-h-[172px]', bg: 'bg-coral', fg: 'text-coral-ink', muted: 'text-coral-ink/80', size: 'text-2xl' },
  { span: 'sm:col-span-1 lg:col-span-3', minH: 'min-h-[172px]', bg: 'bg-surface', fg: 'text-ink', muted: 'text-ink-muted', size: 'text-2xl' },
  { span: 'sm:col-span-1 lg:col-span-4', minH: 'min-h-[160px]', bg: 'bg-accent', fg: 'text-accent-ink', muted: 'text-accent-ink/80', size: 'text-2xl sm:text-3xl' },
  { span: 'sm:col-span-1 lg:col-span-5', minH: 'min-h-[160px]', bg: 'bg-surface-2', fg: 'text-ink', muted: 'text-ink-muted', size: 'text-2xl sm:text-3xl' },
  { span: 'sm:col-span-2 lg:col-span-3', minH: 'min-h-[160px]', bg: 'bg-coral', fg: 'text-coral-ink', muted: 'text-coral-ink/80', size: 'text-2xl' },
];

export function CategoryMosaic({
  categories,
  isLoading,
}: {
  categories: MosaicCategory[];
  isLoading: boolean;
}) {
  return (
    <section
      aria-label="Browse by category"
      className="relative w-full bg-bg-deep py-16 sm:py-24"
    >
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-accent">Stacks by subject</p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
              Explore categories
            </h2>
          </div>
          <Link
            href="/catalog"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            All subjects
            <ArrowUpRight className="h-4 w-4" weight="bold" aria-hidden="true" />
          </Link>
        </div>

        {isLoading ? (
          <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12" aria-busy="true">
            {LAYOUT_SLOTS.map((slot, idx) => (
              <div
                key={idx}
                className={`${slot.span} ${slot.minH} rounded-md bg-surface skeleton-bar`}
              />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <p className="mt-10 border-y border-line py-8 text-base text-ink-muted">
            Categories are temporarily unavailable.
          </p>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            {categories.slice(0, 8).map((cat, idx) => {
              const slot = LAYOUT_SLOTS[idx % LAYOUT_SLOTS.length];
              return (
                <motion.div
                  key={cat.name}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{
                    duration: 0.45,
                    delay: (idx % 4) * 0.06,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={slot.span}
                >
                  <Link
                    href={`/catalog?category=${encodeURIComponent(cat.name)}`}
                    className={`group relative flex h-full w-full flex-col justify-between overflow-hidden rounded-md p-6 no-underline transition-transform duration-200 hover:-translate-y-1 ${slot.minH} ${slot.bg} ${slot.fg}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <span className={`font-display font-bold leading-tight ${slot.size}`}>
                        {cat.name}
                      </span>
                      <ArrowUpRight
                        className="h-5 w-5 shrink-0 opacity-75 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        weight="bold"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="mt-8 flex items-end justify-between">
                      {typeof cat.bookCount === 'number' ? (
                        <span className={`font-display text-3xl font-bold leading-none num-tabular ${slot.fg}`}>
                          {cat.bookCount}
                          <span className={`ml-2 font-sans text-sm font-semibold ${slot.muted}`}>
                            {cat.bookCount === 1 ? 'title' : 'titles'}
                          </span>
                        </span>
                      ) : (
                        <span className={`text-sm font-semibold ${slot.muted}`}>Browse shelf</span>
                      )}
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
