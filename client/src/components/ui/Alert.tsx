import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

interface AlertProps {
  tone: 'error' | 'success' | 'warning' | 'info';
  title?: string;
  children: React.ReactNode;
}

const styles = {
  error: 'bg-status-overdue-bg border-status-overdue-border text-status-overdue-fg',
  success: 'bg-status-available-bg border-status-available-border text-status-available-fg',
  warning: 'bg-status-dueSoon-bg border-status-dueSoon-border text-status-dueSoon-fg',
  info: 'bg-bg-subtle border-border-default text-ink-primary',
};

export function Alert({ tone, title, children }: AlertProps) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-md border p-4 text-sm ${styles[tone]}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <div className="space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
