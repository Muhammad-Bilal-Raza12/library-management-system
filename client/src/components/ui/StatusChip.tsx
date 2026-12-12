import React from 'react';
import { CheckCircle2, Clock, AlertCircle, MinusCircle } from 'lucide-react';

export type StatusTone = 'available' | 'dueSoon' | 'overdue' | 'neutral';

interface StatusChipProps {
  tone: StatusTone;
  label: string;
}

const toneStyles: Record<StatusTone, string> = {
  available: 'bg-status-available-bg text-status-available-fg border-status-available-border',
  dueSoon: 'bg-status-dueSoon-bg text-status-dueSoon-fg border-status-dueSoon-border',
  overdue: 'bg-status-overdue-bg text-status-overdue-fg border-status-overdue-border',
  neutral: 'bg-status-neutral-bg text-status-neutral-fg border-status-neutral-border',
};

const toneIcons: Record<StatusTone, React.ReactNode> = {
  available: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
  dueSoon: <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
  overdue: <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
  neutral: <MinusCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />,
};

export function StatusChip({ tone, label }: StatusChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium ${toneStyles[tone]}`}
    >
      {toneIcons[tone]}
      <span>{label}</span>
    </span>
  );
}
