'use client';

import React from 'react';
import { CheckCircle, Info, Warning, WarningCircle } from '@phosphor-icons/react';

interface AlertProps {
  tone: 'error' | 'success' | 'warning' | 'info';
  title?: string;
  children: React.ReactNode;
}

const styles = {
  error: 'bg-danger-bg border-danger-line text-danger',
  success: 'bg-ok-bg border-ok-line text-ok',
  warning: 'bg-warn-bg border-warn-line text-warn',
  info: 'bg-surface border-line-strong text-ink',
};

export function Alert({ tone, title, children }: AlertProps) {
  const Icon =
    tone === 'success'
      ? CheckCircle
      : tone === 'warning'
        ? Warning
        : tone === 'info'
          ? Info
          : WarningCircle;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-md border px-4 py-3 text-sm ${styles[tone]}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" weight="regular" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        <div className="text-ink">{children}</div>
      </div>
    </div>
  );
}
