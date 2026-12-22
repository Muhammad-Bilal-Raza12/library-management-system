'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';

export function HeroOpeningBook() {
  // Starts open by default; mouse hover closes it and leaving reopens it; touch/click toggles.
  const [opened, setOpened] = useState(true);

  return (
    <div className="relative mx-auto flex w-full max-w-[440px] flex-col items-center justify-center px-2 py-4 sm:py-6">
      {/* Warm brass reading-lamp glow behind the volume */}
      <div
        aria-hidden="true"
        className="lamp-glow pointer-events-none absolute inset-0 scale-125"
      />

      {/* Soft floating translucent paper sheets (transform + opacity only) */}
      <div
        aria-hidden="true"
        className="floating-page-a pointer-events-none absolute -top-2 right-4 h-16 w-12 rounded-[2px] border border-[#f5b841]/30 bg-[#f2e9d8]/15 sm:right-2 sm:h-24 sm:w-[74px]"
      >
        <span className="mx-2.5 mt-3 block h-px bg-[#f5b841]/35" />
        <span className="mx-2.5 mt-2 block h-px bg-[#eef1f7]/25" />
        <span className="mx-2.5 mr-4 mt-2 block h-px bg-[#eef1f7]/20" />
      </div>

      <div
        aria-hidden="true"
        className="floating-page-b pointer-events-none absolute bottom-4 left-2 h-14 w-12 rounded-[2px] border border-[#4fc4b5]/30 bg-[#e6edf5]/12 sm:bottom-6 sm:left-0 sm:h-20 sm:w-16"
      >
        <span className="mx-2 mt-3 block h-px bg-[#4fc4b5]/35" />
        <span className="mx-2 mt-2 block h-px bg-[#eef1f7]/25" />
        <span className="mx-2 mr-4 mt-2 block h-px bg-[#eef1f7]/20" />
      </div>

      {/* Interactive 3D hardcover volume — 24px total thickness (back at -12px, front at +12px) */}
      <motion.button
        type="button"
        onClick={() => setOpened((prev) => !prev)}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') setOpened(false);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setOpened(true);
        }}
        aria-label={opened ? 'Close library volume preview' : 'Open library volume preview'}
        aria-pressed={opened}
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        className="hero-book-scene relative flex h-[204px] w-[144px] cursor-pointer items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-8 sm:h-[260px] sm:w-[184px] xl:h-[304px] xl:w-[214px]"
      >
        <div
          className="hero-book relative h-full w-full"
          style={{
            transform: opened
              ? 'translateX(36%) rotateX(8deg) rotateY(-10deg)'
              : 'translateX(0%) rotateX(8deg) rotateY(-18deg)',
          }}
        >
          {/* Back cover (z = -12px) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-l-[3px] rounded-r-md border border-[#9b7d45]/60 bg-[#142034] shadow-pop"
            style={{ transform: 'translateZ(-12px)' }}
          />

          {/* Solid spine flush between back cover (-12px) and front cover (+12px) */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-[24px] rounded-l-[3px] bg-gradient-to-r from-[#0e1624] via-[#1c2c46] to-[#172338]"
            style={{
              transformOrigin: 'left center',
              transform: 'translateZ(-12px) rotateY(-90deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            <span className="absolute inset-x-1 top-5 h-1 bg-[#f5b841]/75" />
            <span className="absolute inset-x-1 bottom-5 h-1 bg-[#f5b841]/75" />
          </div>

          {/* Thin cream right-edge page block (strictly recessed inside top/bottom covers) */}
          <div
            aria-hidden="true"
            className="absolute inset-y-[6px] right-[3px] w-[20px] rounded-r-[1px] border-y border-[#c7ba9e]/70"
            style={{
              transformOrigin: 'right center',
              transform: 'translateZ(-10px) rotateY(90deg)',
              background:
                'repeating-linear-gradient(90deg, #ede4d1 0px, #ede4d1 2px, #d8cbb0 2px, #d8cbb0 3px)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          />

          {/* Top cream page edge */}
          <div
            aria-hidden="true"
            className="absolute left-[2px] right-[3px] top-[6px] h-[20px]"
            style={{
              transformOrigin: 'top center',
              transform: 'translateZ(-10px) rotateX(90deg)',
              background:
                'repeating-linear-gradient(0deg, #ede4d1 0px, #ede4d1 2px, #d8cbb0 2px, #d8cbb0 3px)',
            }}
          />

          {/* Bottom cream page edge */}
          <div
            aria-hidden="true"
            className="absolute bottom-[6px] left-[2px] right-[3px] h-[20px]"
            style={{
              transformOrigin: 'bottom center',
              transform: 'translateZ(-10px) rotateX(-90deg)',
              background:
                'repeating-linear-gradient(0deg, #d8cbb0 0px, #d8cbb0 2px, #ede4d1 2px, #ede4d1 3px)',
            }}
          />

          {/* Inner right page block face (z = -8px; always well behind closed front cover at +12px) */}
          <div
            aria-hidden="true"
            className="absolute inset-y-[6px] left-[2px] right-[4px] rounded-r-[3px] border border-[#b9ab8d]/60 bg-gradient-to-r from-[#d9ccb0] via-[#f2ead9] to-[#dcd0b6]"
            style={{ transform: 'translateZ(-8px)' }}
          >
            <div className="flex h-full flex-col justify-center gap-2 px-4 opacity-55 sm:gap-3 sm:px-6">
              <div className="mb-1 h-1.5 w-2/3 rounded-sm bg-[#243656]/60 sm:h-2" />
              <div className="h-1 w-full bg-[#243656]/35" />
              <div className="h-1 w-11/12 bg-[#243656]/30" />
              <div className="h-1 w-full bg-[#243656]/30" />
              <div className="h-1 w-4/5 bg-[#243656]/30" />
              <div className="mt-1 h-1 w-full bg-[#243656]/25" />
              <div className="h-1 w-10/12 bg-[#243656]/25" />
            </div>
          </div>

          {/* Turning leaf 2 (strictly flat at z = -2px when closed; NEVER rotates forward!) */}
          <div
            aria-hidden="true"
            className="hero-book-page absolute inset-y-[6px] left-[2px] right-[6px] rounded-r-[3px] border border-[#cabca0]/60 bg-[#eee5d2]"
            style={{
              transform: opened
                ? 'translateZ(6px) rotateY(-46deg)'
                : 'translateZ(-2px) rotateY(0deg)',
              transitionDelay: opened ? '120ms' : '0ms',
              opacity: opened ? 1 : 0,
            }}
          >
            <div className="flex h-full flex-col justify-center gap-2 px-4 opacity-35 sm:px-6">
              <div className="h-1 w-5/6 bg-[#243656]/45" />
              <div className="h-1 w-full bg-[#243656]/30" />
              <div className="h-1 w-4/5 bg-[#243656]/30" />
            </div>
          </div>

          {/* Turning leaf 1 (strictly flat at z = +2px when closed; NEVER pierces cover at +12px!) */}
          <div
            aria-hidden="true"
            className="hero-book-page absolute inset-y-[6px] left-[2px] right-[6px] rounded-r-[3px] border border-[#d6c9ae]/70 bg-[#f6f0e3]"
            style={{
              transform: opened
                ? 'translateZ(9px) rotateY(-102deg)'
                : 'translateZ(2px) rotateY(0deg)',
              transitionDelay: opened ? '60ms' : '0ms',
              opacity: opened ? 1 : 0,
            }}
          />

          {/* Two-sided front cover (z = +12px — strictly in front of ALL pages when closed!) */}
          <div
            className="hero-book-cover absolute inset-0 h-full w-full"
            style={{
              transform: opened
                ? 'translateZ(12px) rotateY(-128deg)'
                : 'translateZ(12px) rotateY(0deg)',
            }}
          >
            {/* OUTER front clothbound cover — single consistent opaque design across entire face */}
            <div
              className="absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-l-[3px] rounded-r-md border border-[#f5b841]/55 bg-[#172338] p-3.5 text-left shadow-pop sm:p-5"
              style={{
                transform: 'translateZ(0.5px)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-30"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(245,184,65,0.22) 0%, transparent 48%, rgba(79,196,181,0.16) 100%)',
                }}
              />
              <div className="relative flex items-center justify-between border-b border-[#f5b841]/40 pb-2">
                <span className="font-display text-[10px] font-semibold text-[#f5b841] sm:text-xs">
                  Alder &amp; Oak
                </span>
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[#4fc4b5] sm:h-2 sm:w-2"
                  aria-hidden="true"
                />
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

            {/* INNER pastedown flyleaf (only visible when cover opens past 90deg) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-l-md rounded-r-[3px] border border-[#9b7d45]/50 bg-[#1a2840] p-3.5 shadow-pop sm:p-5"
              style={{
                transform: 'rotateY(180deg) translateZ(0.5px)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
            >
              <div className="h-full w-full rounded-[2px] border border-[#f5b841]/25 bg-[#f2ead9]/95 p-3 sm:p-4">
                <div className="flex h-full flex-col items-center justify-between border border-[#9b7d45]/35 p-2.5 text-center sm:p-3">
                  <span className="h-1 w-8 rounded-full bg-[#9b7d45]/50" />
                  <div className="w-full space-y-1.5">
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
    </div>
  );
}
