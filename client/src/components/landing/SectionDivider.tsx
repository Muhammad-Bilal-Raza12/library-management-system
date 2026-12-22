import React from 'react';

interface DividerProps {
  fill: string;
  flip?: boolean;
  variant?: 'curve' | 'angle' | 'dip';
}

export function SectionDivider({ fill, flip = false, variant = 'curve' }: DividerProps) {
  const path =
    variant === 'angle'
      ? 'M0,80 L1440,8 L1440,80 Z'
      : variant === 'dip'
        ? 'M0,0 Q720,88 1440,0 L1440,80 L0,80 Z'
        : 'M0,64 C360,4 1080,4 1440,64 L1440,80 L0,80 Z';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative -mb-px w-full overflow-hidden leading-none ${
        flip ? 'scale-x-[-1]' : ''
      }`}
    >
      <svg
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
        className="block h-10 w-full sm:h-14 lg:h-20"
      >
        <path d={path} fill={fill} />
      </svg>
    </div>
  );
}
