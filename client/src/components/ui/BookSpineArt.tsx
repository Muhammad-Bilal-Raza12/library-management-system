import React from 'react';

const SHELF_ROWS = [
  [
    { w: 'w-9', h: 'h-40', bg: 'var(--book-1)', band: 'rgba(16,24,38,0.22)' },
    { w: 'w-7', h: 'h-32', bg: 'var(--book-2)', band: 'rgba(16,24,38,0.2)' },
    { w: 'w-11', h: 'h-44', bg: 'var(--book-4)', band: 'rgba(245,184,65,0.45)' },
    { w: 'w-8', h: 'h-36', bg: 'var(--book-3)', band: 'rgba(16,24,38,0.2)' },
    { w: 'w-10', h: 'h-40', bg: 'var(--book-1)', band: 'rgba(16,24,38,0.22)' },
    { w: 'w-6', h: 'h-28', bg: 'var(--book-2)', band: 'rgba(16,24,38,0.2)' },
    { w: 'w-9', h: 'h-44', bg: 'var(--book-4)', band: 'rgba(79,196,181,0.45)' },
  ],
  [
    { w: 'w-8', h: 'h-32', bg: 'var(--book-4)', band: 'rgba(245,184,65,0.4)' },
    { w: 'w-12', h: 'h-40', bg: 'var(--book-3)', band: 'rgba(16,24,38,0.22)' },
    { w: 'w-7', h: 'h-36', bg: 'var(--book-1)', band: 'rgba(16,24,38,0.2)' },
    { w: 'w-10', h: 'h-44', bg: 'var(--book-2)', band: 'rgba(16,24,38,0.22)' },
    { w: 'w-8', h: 'h-32', bg: 'var(--book-4)', band: 'rgba(239,122,101,0.45)' },
    { w: 'w-9', h: 'h-40', bg: 'var(--book-1)', band: 'rgba(16,24,38,0.2)' },
  ],
];

export function BookSpineArt({ caption }: { caption?: string }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-full min-h-[280px] flex-col justify-end overflow-hidden rounded-xl border border-line bg-surface p-6 md:p-8"
    >
      <div className="lamp-glow pointer-events-none absolute -top-16 left-1/2 h-64 w-64 -translate-x-1/2" />
      <div className="relative space-y-6">
        {SHELF_ROWS.map((row, rowIdx) => (
          <div key={rowIdx}>
            <div className="flex items-end justify-center gap-2">
              {row.map((spine, idx) => (
                <div
                  key={idx}
                  style={{ backgroundColor: spine.bg }}
                  className={`relative rounded-t-sm shadow-shelf ${spine.w} ${spine.h} ${
                    rowIdx === 0 && idx === 3 ? '-rotate-2 origin-bottom' : ''
                  } ${rowIdx === 1 && idx === 4 ? 'rotate-2 origin-bottom' : ''}`}
                >
                  <span
                    style={{ backgroundColor: spine.band }}
                    className="absolute inset-x-0 top-4 h-1.5"
                  />
                  <span
                    style={{ backgroundColor: spine.band }}
                    className="absolute inset-x-0 bottom-5 h-1"
                  />
                  <span className="absolute inset-y-0 left-0 w-1 bg-white/15" />
                  <span className="absolute inset-y-0 right-0 w-1 bg-black/25" />
                </div>
              ))}
            </div>
            <div className="h-3.5 w-full rounded-sm border-t-2 border-shelf-edge bg-shelf" />
          </div>
        ))}
      </div>
      {caption && (
        <p className="relative mt-6 text-center font-display text-lg font-semibold text-ink">
          {caption}
        </p>
      )}
    </div>
  );
}
