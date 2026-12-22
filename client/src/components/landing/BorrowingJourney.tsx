'use client';

import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';

const STEPS = [
  {
    num: '01',
    title: 'Search',
    body: 'Browse titles, authors, ISBNs, and subjects with live copy counts straight from the stacks.',
    dot: 'bg-primary',
  },
  {
    num: '02',
    title: 'Reserve',
    body: 'Place a hold online when all copies are checked out. We hold your copy at the desk for 3 days.',
    dot: 'bg-accent',
  },
  {
    num: '03',
    title: 'Collect',
    body: 'Show your library card at the circulation desk during reading room hours to check out your books.',
    dot: 'bg-coral',
  },
  {
    num: '04',
    title: 'Return',
    body: 'Bring items back within 14 days, or renew online up to 2 times when nobody else is waiting.',
    dot: 'bg-primary',
  },
];

export function BorrowingJourney() {
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 75%', 'end 55%'],
  });
  const lineScaleX = useTransform(scrollYProgress, [0, 1], [0, 1]);
  const lineScaleY = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <section
      ref={sectionRef}
      aria-label="How borrowing works"
      className="relative w-full bg-surface py-20 sm:py-28"
    >
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-primary">Four simple steps</p>
          <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
            How borrowing works
          </h2>
        </div>

        <div className="relative mt-14">
          {/* Desktop horizontal scroll-drawing line (transform scaleX only) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-6 right-6 top-6 hidden h-px bg-line lg:block"
          >
            <motion.div
              className="h-[2px] w-full origin-left bg-primary"
              style={{ scaleX: lineScaleX }}
            />
          </div>

          {/* Mobile/tablet vertical scroll-drawing line (transform scaleY only) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-4 left-[19px] top-4 w-px bg-line lg:hidden"
          >
            <motion.div
              className="h-full w-[2px] origin-top bg-primary"
              style={{ scaleY: lineScaleY }}
            />
          </div>

          <ol className="relative grid grid-cols-1 gap-10 lg:grid-cols-4 lg:gap-8">
            {STEPS.map((step, idx) => (
              <motion.li
                key={step.num}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="relative pl-14 lg:pl-0 lg:pt-16"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-0 inline-flex h-10 w-10 items-center justify-center rounded-full border border-line-strong bg-bg font-display text-sm font-bold text-ink num-tabular lg:h-12 lg:w-12 lg:text-base"
                >
                  <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ${step.dot}`} />
                  {step.num}
                </span>

                <h3 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                  {step.title}
                </h3>
                <p className="mt-2 text-base leading-relaxed text-ink-muted">
                  {step.body}
                </p>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
