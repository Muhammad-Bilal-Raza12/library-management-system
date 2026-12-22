'use client';

import React from 'react';
import { CheckCircle, Info, Warning, WarningCircle } from '@phosphor-icons/react';

interface AlertProps {
  tone: 'error' | 'success' | 'warning' | 'info';
  title?: string;
  children: React.ReactNode;
}

const styles = {
  error: 'bg-surface-error-subtle border-line-error text-txt-error',
  success: 'bg-surface-success-subtle border-line-success text-txt-success',
  warning: 'bg-surface-warning-subtle border-line-warning text-txt-warning',
  info: 'bg-surface-info-subtle border-line-action-primary text-txt-info',
};

const iconColors = {
  error: 'text-ico-error',
  success: 'text-ico-success',
  warning: 'text-ico-warning',
  info: 'text-ico-info',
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
      className={`flex items-start gap-3 rounded-xl border p-4 body-6 ${styles[tone]}`}
    >
      <Icon
        className={`mt-0.5 h-5 w-5 shrink-0 ${iconColors[tone]}`}
        weight="regular"
        aria-hidden="true"
      />
      <div className="min-w-0 space-y-1">
        {title && <p className="body-4">{title}</p>}
        <div className="text-txt-primary">{children}</div>
      </div>
    </div>
  );
}
