import React from 'react';

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-bar rounded-lg bg-surface-tertiary ${className}`}
    />
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading page content">
      <SkeletonBlock className="h-4 w-24" />
      <SkeletonBlock className="h-8 w-1/2 max-w-sm" />
      <SkeletonBlock className="h-4 w-3/4 max-w-md" />
      <div className="mt-6 space-y-3">
        <SkeletonBlock className="h-24 w-full rounded-2xl" />
        <SkeletonBlock className="h-24 w-full rounded-2xl" />
        <SkeletonBlock className="h-24 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading table rows"
      className="surface-card overflow-hidden p-4"
    >
      <div className="space-y-3">
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((_, idx) => (
            <SkeletonBlock key={`head-${idx}`} className="h-4 w-2/3" />
          ))}
        </div>
        <div className="divider-h" />
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div key={`row-${rowIdx}`} className="space-y-3">
            <div
              className="grid gap-4 py-2"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }).map((_, colIdx) => (
                <SkeletonBlock
                  key={`cell-${rowIdx}-${colIdx}`}
                  className={colIdx === 0 ? 'h-4 w-3/4' : 'h-4 w-1/2'}
                />
              ))}
            </div>
            {rowIdx < rows - 1 && <div className="divider-h" />}
          </div>
        ))}
      </div>
    </div>
  );
}
