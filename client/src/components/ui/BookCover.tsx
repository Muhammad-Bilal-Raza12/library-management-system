'use client';

import React, { useEffect, useState } from 'react';

interface BookCoverProps {
  title: string;
  authors: string[];
  coverUrl: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'grid' | 'card' | 'rail';
  fit?: 'cover' | 'contain';
}

const SPINE_PALETTE = [
  { bg: 'var(--book-1)', fg: 'var(--book-ink-1)' },
  { bg: 'var(--book-2)', fg: 'var(--book-ink-2)' },
  { bg: 'var(--book-3)', fg: 'var(--book-ink-3)' },
  { bg: 'var(--book-4)', fg: 'var(--book-ink-4)' },
];

function hashTitle(title: string): number {
  let h = 0;
  for (let i = 0; i < title.length; i += 1) {
    h = (h * 31 + title.charCodeAt(i)) >>> 0;
  }
  return h;
}

const dimensions = {
  xs: 'h-14 w-10',
  sm: 'h-[120px] w-[88px]',
  md: 'h-36 w-24',
  lg: 'h-80 w-56',
  grid: 'aspect-[2/3] w-full',
  card: 'h-[208px] sm:h-[224px] w-full',
  rail: 'aspect-[2/3] w-full',
};

export function BookCover({ title, authors, coverUrl, size = 'sm', fit }: BookCoverProps) {
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>('loading');
  useEffect(() => {
    setImgState('loading');
  }, [coverUrl]);

  const resolvedFit = fit ?? (size === 'card' || size === 'grid' || size === 'lg' ? 'contain' : 'cover');
  const style = SPINE_PALETTE[hashTitle(title) % SPINE_PALETTE.length];
  const primaryAuthor = authors[0] ?? 'Unknown author';
  const showImage = Boolean(coverUrl) && imgState !== 'error';
  const imageLoaded = showImage && imgState === 'loaded';
  const useContain = resolvedFit === 'contain';

  return (
    <div
      role="img"
      aria-label={`Cover for ${title} by ${primaryAuthor}`}
      style={
        imageLoaded && useContain
          ? undefined
          : {
              backgroundColor: style.bg,
              color: style.fg,
            }
      }
      className={`relative flex shrink-0 select-none flex-col justify-between overflow-hidden rounded-sm ${
        imageLoaded && useContain
          ? 'border border-line/70 bg-bg-deep/90 shadow-sm'
          : 'shadow-shelf'
      } ${
        size === 'xs'
          ? 'p-1 pl-1.5'
          : size === 'sm'
            ? 'p-2 pl-2.5'
            : size === 'card'
              ? 'p-3 pl-3.5'
              : size === 'rail'
                ? 'p-5 pl-6'
                : 'p-3.5 pl-4'
      } ${dimensions[size]}`}
    >
      {!(imageLoaded && useContain) && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-black/20"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/20"
          />
          <div className="min-w-0">
            <p
              className={`font-display font-bold leading-tight break-words ${
                size === 'rail'
                  ? 'line-clamp-5 text-xl'
                  : size === 'lg' || size === 'grid'
                    ? 'line-clamp-5 text-lg'
                    : size === 'card'
                      ? 'line-clamp-4 text-sm leading-snug'
                      : size === 'xs'
                        ? 'line-clamp-2 text-[7px] leading-[1.15]'
                        : size === 'sm'
                          ? 'line-clamp-4 text-[11px] leading-[1.2]'
                          : 'line-clamp-4 text-xs'
              }`}
            >
              {title}
            </p>
          </div>
          {size !== 'xs' && (
            <p
              className={`truncate opacity-90 ${
                size === 'lg' || size === 'grid' || size === 'rail'
                  ? 'text-sm font-medium'
                  : size === 'card'
                    ? 'text-xs font-medium'
                    : size === 'sm'
                      ? 'text-[10px]'
                      : 'text-xs'
              }`}
            >
              {primaryAuthor}
            </p>
          )}
        </>
      )}

      {showImage &&
        (useContain ? (
          <div className="absolute inset-0 flex items-center justify-center p-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl!}
              alt={`Cover of ${title}`}
              loading="lazy"
              onLoad={() => setImgState('loaded')}
              onError={() => setImgState('error')}
              className={`h-full w-full rounded-[2px] object-contain shadow-md transition-opacity duration-300 ${
                imgState === 'loaded' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={coverUrl!}
            alt={`Cover of ${title}`}
            loading="lazy"
            onLoad={() => setImgState('loaded')}
            onError={() => setImgState('error')}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
              imgState === 'loaded' ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}
    </div>
  );
}
