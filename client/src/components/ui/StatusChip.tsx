'use client';

import React from 'react';
import { CheckCircle, Clock, MinusCircle, WarningCircle } from '@phosphor-icons/react';

export type StatusTone = 'available' | 'dueSoon' | 'overdue' | 'neutral';

interface StatusChipProps {
  tone: StatusTone;
  label: string;
}

const toneStyles: Record<StatusTone, string> = {
  available: 'bg-ok-bg text-ok border-ok-line',
  dueSoon: 'bg-warn-bg text-warn border-warn-line',
  overdue: 'bg-danger-bg text-danger border-danger-line',
  neutral: 'bg-surface text-ink-muted border-line',
};

const toneIcons: Record<StatusTone, React.ReactNode> = {
  available: <CheckCircle className="h-3.5 w-3.5 shrink-0" weight="bold" aria-hidden="true" />,
  dueSoon: <Clock className="h-3.5 w-3.5 shrink-0" weight="bold" aria-hidden="true" />,
  overdue: <WarningCircle className="h-3.5 w-3.5 shrink-0" weight="bold" aria-hidden="true" />,
  neutral: <MinusCircle className="h-3.5 w-3.5 shrink-0" weight="bold" aria-hidden="true" />,
};

export function StatusChip({ tone, label }: StatusChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-semibold ${toneStyles[tone]}`}
    >
      {toneIcons[tone]}
      <span>{label}</span>
    </span>
  );
}
