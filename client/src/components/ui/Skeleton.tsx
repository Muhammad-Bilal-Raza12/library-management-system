import React from 'react';

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-bar rounded-sm bg-surface-2 ${className}`}
    />
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading page content">
      <SkeletonBlock className="h-9 w-56 max-w-full" />
      <SkeletonBlock className="h-5 w-80 max-w-full" />
      <div className="mt-6 space-y-3">
        <SkeletonBlock className="h-20 w-full" />
        <SkeletonBlock className="h-20 w-full" />
        <SkeletonBlock className="h-20 w-full" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading table rows" className="space-y-3 py-2">
      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, idx) => (
          <SkeletonBlock key={`head-${idx}`} className="h-4 w-2/3" />
        ))}
      </div>
      <div className="h-px w-full bg-line" />
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div key={`row-${rowIdx}`} className="space-y-3">
          <div
            className="grid gap-4 py-1.5"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, colIdx) => (
              <SkeletonBlock
                key={`cell-${rowIdx}-${colIdx}`}
                className={colIdx === 0 ? 'h-4 w-3/4' : 'h-4 w-1/2'}
              />
            ))}
          </div>
          {rowIdx < rows - 1 && <div className="h-px w-full bg-line" />}
        </div>
      ))}
    </div>
  );
}
