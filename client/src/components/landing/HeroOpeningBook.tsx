'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';

export function HeroOpeningBook() {
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setOpened(true), 420);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="relative mx-auto flex w-full max-w-[440px] flex-col items-center justify-center px-2 py-6 sm:py-10">
      {/* Warm brass reading-lamp glow behind the volume */}
      <div
        aria-hidden="true"
        className="lamp-glow pointer-events-none absolute inset-0 scale-125"
      />

      {/* Soft floating translucent paper sheets (transform + opacity only) */}
      <div
        aria-hidden="true"
        className="floating-page-a pointer-events-none absolute -top-1 right-4 h-16 w-12 rounded-[2px] border border-[#f5b841]/30 bg-[#f2e9d8]/15 sm:right-2 sm:h-24 sm:w-[74px]"
      >
        <span className="mx-2.5 mt-3 block h-px bg-[#f5b841]/35" />
        <span className="mx-2.5 mt-2 block h-px bg-[#eef1f7]/25" />
        <span className="mx-2.5 mr-4 mt-2 block h-px bg-[#eef1f7]/20" />
      </div>

      <div
        aria-hidden="true"
        className="floating-page-b pointer-events-none absolute bottom-16 left-2 h-14 w-12 rounded-[2px] border border-[#4fc4b5]/30 bg-[#e6edf5]/12 sm:left-0 sm:h-20 sm:w-16"
      >
        <span className="mx-2 mt-3 block h-px bg-[#4fc4b5]/35" />
        <span className="mx-2 mt-2 block h-px bg-[#eef1f7]/25" />
        <span className="mx-2 mr-4 mt-2 block h-px bg-[#eef1f7]/20" />
      </div>

      {/* Interactive 3D hardcover volume — centered open spread fits cleanly at 360px+ */}
      <motion.button
        type="button"
        onClick={() => setOpened((prev) => !prev)}
        onMouseEnter={() => setOpened(true)}
        aria-label={opened ? 'Close library volume preview' : 'Open library volume preview'}
        aria-pressed={opened}
        initial={{ opacity: 0, y: 22, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        className="hero-book-scene group relative flex h-[196px] w-[138px] cursor-pointer items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-8 sm:h-[252px] sm:w-[176px] xl:h-[296px] xl:w-[208px]"
      >
        <div
          className="hero-book relative h-full w-full"
          style={{
            transform: opened
              ? 'translateX(36%) rotateX(10deg) rotateY(-12deg)'
              : 'translateX(0%) rotateX(10deg) rotateY(-22deg)',
          }}
        >
          {/* Back cover */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-l-[3px] rounded-r-md border border-[#9b7d45]/55 bg-[#172338] shadow-pop"
            style={{ transform: 'translateZ(-16px)' }}
          />

          {/* Cream page block */}
          <div
            aria-hidden="true"
            className="absolute inset-y-2 left-1.5 right-0 rounded-r-[4px] border-b border-r border-t border-[#b9ab8d]/60 bg-gradient-to-r from-[#d9ccb0] via-[#f2ead9] to-[#dcd0b6]"
            style={{ transform: 'translateZ(-4px)' }}
          >
            <div className="flex h-full flex-col justify-center gap-2 px-4 opacity-50 sm:gap-3 sm:px-6">
              <div className="mb-1 h-1.5 w-2/3 rounded-sm bg-[#243656]/60 sm:h-2" />
              <div className="h-1 w-full bg-[#243656]/35" />
              <div className="h-1 w-11/12 bg-[#243656]/30" />
              <div className="h-1 w-full bg-[#243656]/30" />
              <div className="h-1 w-4/5 bg-[#243656]/30" />
              <div className="mt-1 h-1 w-full bg-[#243656]/25" />
              <div className="h-1 w-10/12 bg-[#243656]/25" />
            </div>
          </div>

          {/* Turning leaf 2 */}
          <div
            aria-hidden="true"
            className="hero-book-page absolute inset-y-2 left-1.5 right-1 rounded-r-[3px] border border-[#cabca0]/60 bg-[#eee5d2]"
            style={{
              transform: opened
                ? 'translateZ(-1px) rotateY(-46deg)'
                : 'translateZ(-1px) rotateY(-2deg)',
              transitionDelay: opened ? '120ms' : '0ms',
            }}
          >
            <div className="flex h-full flex-col justify-center gap-2 px-4 opacity-35 sm:px-6">
              <div className="h-1 w-5/6 bg-[#243656]/45" />
              <div className="h-1 w-full bg-[#243656]/30" />
              <div className="h-1 w-4/5 bg-[#243656]/30" />
            </div>
          </div>

          {/* Turning leaf 1 */}
          <div
            aria-hidden="true"
            className="hero-book-page absolute inset-y-2 left-1.5 right-1 rounded-r-[3px] border border-[#d6c9ae]/70 bg-[#f6f0e3]"
            style={{
              transform: opened
                ? 'translateZ(1px) rotateY(-98deg)'
                : 'translateZ(1px) rotateY(-1deg)',
              transitionDelay: opened ? '60ms' : '30ms',
            }}
          />

          {/* Spine */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-6 rounded-l-[3px] bg-gradient-to-r from-[#0e1624] via-[#1c2c46] to-[#172338]"
            style={{
              transform: 'rotateY(-90deg) translateX(-12px) translateZ(12px)',
            }}
          >
            <span className="absolute inset-x-1 top-5 h-1 bg-[#f5b841]/75" />
            <span className="absolute inset-x-1 bottom-5 h-1 bg-[#f5b841]/75" />
          </div>

          {/* Two-sided front cover (no bleed-through mirrored text!) */}
          <div
            className="hero-book-cover absolute inset-0"
            style={{
              transform: opened
                ? 'translateZ(2px) rotateY(-126deg)'
                : 'translateZ(2px) rotateY(0deg)',
            }}
          >
            {/* OUTER front clothbound cover */}
            <div
              className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-l-[3px] rounded-r-md border border-[#f5b841]/55 bg-[#172338] p-3.5 text-left shadow-pop sm:p-5"
              style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-25"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(245,184,65,0.22) 0%, transparent 48%, rgba(79,196,181,0.16) 100%)',
                }}
              />
              <div className="relative flex items-center justify-between border-b border-[#f5b841]/40 pb-2">
                <span className="font-display text-[10px] font-semibold text-[#f5b841] sm:text-xs">
                  Alder &amp; Oak
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#4fc4b5] sm:h-2 sm:w-2" aria-hidden="true" />
              </div>

              <div className="relative space-y-1.5 border border-[#f5b841]/35 p-2.5 sm:space-y-2 sm:p-3.5">
                <span className="block h-1 w-7 bg-[#f5b841] sm:w-10" aria-hidden="true" />
                <p className="font-display text-xs font-bold leading-snug text-[#eef1f7] sm:text-base xl:text-lg">
                  Reading Room Collection
                </p>
                <span className="block h-px w-full bg-[#eef1f7]/25" aria-hidden="true" />
              </div>

              <div className="relative flex items-center justify-between text-[9px] font-semibold text-[#aebacf] sm:text-[11px]">
                <span>Stacks</span>
                <span className="h-1.5 w-6 rounded-full bg-[#ef7a65]/85 sm:w-8" aria-hidden="true" />
              </div>
            </div>

            {/* INNER pastedown flyleaf (visible when cover opens) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-l-md rounded-r-[3px] border border-[#9b7d45]/50 bg-[#1a2840] p-3.5 shadow-pop sm:p-5"
              style={{
                transform: 'rotateY(180deg)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
            >
              <div className="h-full w-full rounded-[2px] border border-[#f5b841]/25 bg-[#f2ead9]/95 p-3 sm:p-4">
                <div className="flex h-full flex-col items-center justify-between border border-[#9b7d45]/35 p-2.5 text-center sm:p-3">
                  <span className="h-1 w-8 rounded-full bg-[#9b7d45]/50" />
                  <div className="space-y-1.5 w-full">
                    <span className="mx-auto block h-1 w-2/3 bg-[#172338]/25" />
                    <span className="mx-auto block h-1 w-1/2 bg-[#172338]/20" />
                  </div>
                  <span className="h-1 w-5 rounded-full bg-[#ef7a65]/50" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.button>

      <p className="relative mt-8 text-xs font-medium text-ink-muted">
        {opened ? 'Tap the volume to close' : 'Tap the volume to open'}
      </p>
    </div>
  );
}
