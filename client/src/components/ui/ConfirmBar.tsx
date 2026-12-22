'use client';

import React from 'react';
import { Warning } from '@phosphor-icons/react';
import { Button } from '@/components/ui/Button';

interface ConfirmBarProps {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'warning' | 'error';
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmBar({
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'warning',
  isLoading = false,
  onConfirm,
  onCancel,
}: ConfirmBarProps) {
  const toneClasses =
    tone === 'error'
      ? 'border-line-error bg-surface-error-subtle'
      : 'border-line-warning bg-surface-warning-subtle';
  const iconClass = tone === 'error' ? 'text-ico-error' : 'text-ico-warning';

  return (
    <div
      role="alertdialog"
      aria-label={title}
      className={`flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${toneClasses}`}
    >
      <div className="flex items-start gap-3">
        <Warning className={`mt-0.5 h-5 w-5 shrink-0 ${iconClass}`} weight="regular" aria-hidden="true" />
        <div className="space-y-1">
          <p className="title-4 text-txt-primary">{title}</p>
          <p className="body-6 text-txt-secondary">{description}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={tone === 'error' ? 'error' : 'primary'}
          size="sm"
          isLoading={isLoading}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button type="button" variant="tertiary" size="sm" onClick={onCancel} disabled={isLoading}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}
