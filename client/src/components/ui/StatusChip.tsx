'use client';

import React from 'react';
import { CheckCircle, Clock, MinusCircle, WarningCircle } from '@phosphor-icons/react';

export type StatusTone = 'available' | 'dueSoon' | 'overdue' | 'neutral';

interface StatusChipProps {
  tone: StatusTone;
  label: string;
}

const toneStyles: Record<StatusTone, string> = {
  available: 'bg-surface-success-subtle text-txt-success border-line-success',
  dueSoon: 'bg-surface-warning-subtle text-txt-warning border-line-warning',
  overdue: 'bg-surface-error-subtle text-txt-error border-line-error',
  neutral: 'bg-surface-secondary text-txt-secondary border-line-secondary',
};

const toneIcons: Record<StatusTone, React.ReactNode> = {
  available: <CheckCircle className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />,
  dueSoon: <Clock className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />,
  overdue: <WarningCircle className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />,
  neutral: <MinusCircle className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />,
};

export function StatusChip({ tone, label }: StatusChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 caption-3 ${toneStyles[tone]}`}
    >
      {toneIcons[tone]}
      <span>{label}</span>
    </span>
  );
}
