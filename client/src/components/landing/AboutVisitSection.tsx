'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, Clock, MapPinLine } from '@phosphor-icons/react';

export function AboutVisitSection() {
  const wrapRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: wrapRef,
    offset: ['start end', 'end start'],
  });
  const imageY = useTransform(scrollYProgress, [0, 1], [-22, 22]);

  return (
    <section
      ref={wrapRef}
      aria-label="About and visit"
      className="relative w-full bg-bg-deep py-20 sm:py-28"
    >
      <div className="mx-auto max-w-page px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Parallax stacks photograph with overlapping brass plaque */}
          <div className="relative lg:col-span-7">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-line bg-surface shadow-pop">
              <motion.img
                src="/images/about-stacks.jpg"
                alt="Evening reading stacks illuminated by hanging brass lamps"
                style={{ y: imageY, scale: 1.08 }}
                className="h-full w-full object-cover will-change-transform"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101826]/70 via-transparent to-[#101826]/20"
              />
            </div>

            <div className="relative z-10 mx-4 -mt-10 rounded-md border border-primary/40 bg-surface/95 p-5 shadow-pop backdrop-blur-sm sm:mx-0 sm:ml-auto sm:-mt-14 sm:mr-6 sm:max-w-xs">
              <div className="flex items-center gap-2 text-primary">
                <Clock className="h-5 w-5 shrink-0" weight="bold" aria-hidden="true" />
                <span className="font-display text-sm font-bold">Opening hours</span>
              </div>
              <p className="mt-2 font-display text-xl font-bold text-ink num-tabular">
                08:30 to 20:00
              </p>
              <p className="mt-0.5 text-sm text-ink-muted">Monday to Saturday</p>
            </div>
          </div>

          {/* Editorial copy */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 lg:col-span-5"
          >
            <p className="text-sm font-semibold text-accent">About and visit</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
              Main Branch Reading Room and Stacks
            </h2>
            <p className="text-lg leading-relaxed text-ink-muted">
              A calm municipal reading room built for long evenings with good books. Walk the stacks
              in person, browse shelf call numbers online before you visit, and pick up holds at the
              circulation desk.
            </p>

            <div className="space-y-4 border-t border-line pt-6">
              <div className="flex items-start gap-3">
                <MapPinLine className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-ink">Main Branch Reading Room and Stacks</p>
                  <p className="text-sm text-ink-muted">
                    Ask at the circulation desk for reading room seating and stack assistance.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-ink num-tabular">Monday to Saturday, 08:30 to 20:00</p>
                  <p className="text-sm text-ink-muted">Closed Sundays and library holidays.</p>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <Link
                href="/catalog"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-line-strong px-6 text-base font-semibold text-ink transition-colors hover:border-primary hover:bg-surface hover:text-primary"
              >
                Explore the stacks
                <ArrowRight className="h-4 w-4" weight="bold" aria-hidden="true" />
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
