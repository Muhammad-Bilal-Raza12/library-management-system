'use client';

import React, { useState } from 'react';

interface BookCoverProps {
  title: string;
  authors: string[];
  coverUrl: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const ARCHIVAL_SPINE_STYLES = [
  { bg: 'var(--core-primary-500)', fg: 'var(--core-grayscale-50)', border: 'var(--core-primary-800)', rule: 'var(--core-accent-300)' },
  { bg: 'var(--core-secondary-700)', fg: 'var(--core-grayscale-50)', border: 'var(--core-secondary-900)', rule: 'var(--core-grayscale-200)' },
  { bg: 'var(--core-accent-700)', fg: 'var(--core-grayscale-50)', border: 'var(--core-accent-900)', rule: 'var(--core-grayscale-150)' },
  { bg: 'var(--core-grayscale-750)', fg: 'var(--core-grayscale-50)', border: 'var(--core-grayscale-850)', rule: 'var(--core-accent-200)' },
  { bg: 'var(--core-grayscale-150)', fg: 'var(--core-grayscale-870)', border: 'var(--core-grayscale-450)', rule: 'var(--core-primary-500)' },
];

function hashTitle(title: string): number {
  let h = 0;
  for (let i = 0; i < title.length; i += 1) {
    h = (h * 31 + title.charCodeAt(i)) >>> 0;
  }
  return h;
}

const dimensions = {
  sm: 'h-28 w-20',
  md: 'h-36 w-24',
  lg: 'h-72 w-48',
};

export function BookCover({ title, authors, coverUrl, size = 'sm' }: BookCoverProps) {
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const style = ARCHIVAL_SPINE_STYLES[hashTitle(title) % ARCHIVAL_SPINE_STYLES.length];
  const primaryAuthor = authors[0] ?? 'Unknown author';
  const showImage = Boolean(coverUrl) && imgState !== 'error';

  return (
    <div
      role="img"
      aria-label={`Cover for ${title} by ${primaryAuthor}`}
      style={{
        backgroundColor: style.bg,
        color: style.fg,
        borderColor: style.border,
      }}
      className={`relative flex shrink-0 select-none flex-col justify-between overflow-hidden rounded-lg border p-2 ${dimensions[size]}`}
    >
      <div className="space-y-2">
        <p
          className={
            size === 'lg'
              ? 'line-clamp-5 break-words title-3'
              : 'line-clamp-4 break-words caption-4'
          }
        >
          {title}
        </p>
        <div
          aria-hidden="true"
          style={{ backgroundColor: style.rule }}
          className="h-px w-full opacity-75"
        />
      </div>
      <p className="truncate caption-5 opacity-90">{primaryAuthor}</p>

      {showImage && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={coverUrl!}
          alt={`Cover of ${title}`}
          loading="lazy"
          onLoad={() => setImgState('loaded')}
          onError={() => setImgState('error')}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ease-curve ${
            imgState === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
