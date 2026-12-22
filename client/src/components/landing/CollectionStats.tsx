'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'motion/react';

function CountUpNumber({ value, loading }: { value: number | null; loading: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const [display, setDisplay] = useState<number>(0);

  useEffect(() => {
    if (value === null || loading) return;
    if (!inView) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(value);
      return;
    }

    const duration = 900;
    const start = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [value, loading, inView]);

  if (loading || value === null) {
    return (
      <span ref={ref} className="inline-block h-14 w-24 rounded-sm bg-surface-2 skeleton-bar" />
    );
  }

  return (
    <span ref={ref} className="num-tabular">
      {display.toLocaleString()}
    </span>
  );
}

interface CollectionStatsProps {
  totalTitles: number | null;
  availableTitles: number | null;
  categoryCount: number | null;
  isLoading: boolean;
}

export function CollectionStats({
  totalTitles,
  availableTitles,
  categoryCount,
  isLoading,
}: CollectionStatsProps) {
  const stats = [
    {
      label: 'Total books in catalog',
      value: totalTitles,
      accent: 'text-primary',
      bar: 'bg-primary',
    },
    {
      label: 'Available on shelves now',
      value: availableTitles,
      accent: 'text-accent',
      bar: 'bg-accent',
    },
    {
      label: 'Subject categories',
      value: categoryCount,
      accent: 'text-coral',
      bar: 'bg-coral',
    },
  ];

  return (
    <section
      aria-label="Collection overview"
      className="relative z-10 w-full bg-surface pb-16 pt-10 sm:pb-20 sm:pt-14"
    >
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {stats.map((stat, idx) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-start gap-2 py-7 sm:px-8 sm:py-2 first:sm:pl-0 last:sm:pr-0"
            >
              <span aria-hidden="true" className={`h-1 w-10 rounded-full ${stat.bar}`} />
              <p
                className={`mt-2 font-display text-5xl font-bold leading-none tracking-tight sm:text-6xl lg:text-7xl ${stat.accent}`}
              >
                <CountUpNumber value={stat.value} loading={isLoading} />
              </p>
              <p className="text-base font-medium text-ink-muted">{stat.label}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
