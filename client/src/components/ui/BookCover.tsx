'use client';

import React, { useState } from 'react';

interface BookCoverProps {
  title: string;
  authors: string[];
  coverUrl: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const ARCHIVAL_SPINE_STYLES = [
  { bg: '#1B4332', fg: '#F8F6F1', border: '#143326', rule: '#9A4E24' },
  { bg: '#2C3E35', fg: '#F8F6F1', border: '#1E2C25', rule: '#D3CBB9' },
  { bg: '#6E3719', fg: '#F8F6F1', border: '#542912', rule: '#E4DED2' },
  { bg: '#3B3731', fg: '#F8F6F1', border: '#292622', rule: '#C8A97E' },
  { bg: '#ECE6DA', fg: '#1C1B18', border: '#D3CBB9', rule: '#1B4332' },
];

function hashTitle(title: string): number {
  let h = 0;
  for (let i = 0; i < title.length; i += 1) {
    h = (h * 31 + title.charCodeAt(i)) >>> 0;
  }
  return h;
}

const dimensions = {
  sm: 'h-24 w-16',
  md: 'h-32 w-22',
  lg: 'h-72 w-48',
};

export function BookCover({ title, authors, coverUrl, size = 'sm' }: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const style = ARCHIVAL_SPINE_STYLES[hashTitle(title) % ARCHIVAL_SPINE_STYLES.length];
  const primaryAuthor = authors[0] ?? 'Unknown author';

  if (coverUrl && !imgFailed) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-sm border border-border-default bg-bg-subtle ${dimensions[size]}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverUrl}
          alt={`Cover of ${title}`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`Typographic cover for ${title} by ${primaryAuthor}`}
      style={{
        backgroundColor: style.bg,
        color: style.fg,
        borderColor: style.border,
      }}
      className={`flex shrink-0 flex-col justify-between rounded-sm border p-2.5 select-none ${dimensions[size]}`}
    >
      <div
        style={{ borderBottomColor: style.rule }}
        className="border-b pb-1.5"
      >
        <p
          className={`font-serif font-semibold leading-tight ${
            size === 'lg' ? 'line-clamp-5 text-base' : 'line-clamp-3 text-xs'
          }`}
        >
          {title}
        </p>
      </div>
      <p
        className={`truncate font-sans opacity-85 ${
          size === 'lg' ? 'text-xs' : 'text-[10px]'
        }`}
      >
        {primaryAuthor}
      </p>
    </div>
  );
}
