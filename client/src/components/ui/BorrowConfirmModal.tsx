'use client';

import React, { useEffect } from 'react';
import { X } from '@phosphor-icons/react';
import { BookCover } from '@/components/ui/BookCover';
import { Button } from '@/components/ui/Button';

export interface BorrowCandidate {
  id: string;
  title: string;
  authors: string[];
  coverUrl: string | null;
  isHeldCopy?: boolean;
}

interface BorrowConfirmModalProps {
  book: BorrowCandidate | null;
  loanDays?: number;
  maxLoans?: number;
  maxRenewals?: number;
  finePerDay?: number;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function BorrowConfirmModal({
  book,
  loanDays = 14,
  maxLoans = 5,
  maxRenewals = 2,
  finePerDay = 1.0,
  busy = false,
  onConfirm,
  onClose,
}: BorrowConfirmModalProps) {
  useEffect(() => {
    if (!book) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [book, busy, onClose]);

  if (!book) return null;

  const today = new Date();
  const dueDate = new Date(today.getTime() + loanDays * 86400000);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="borrow-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
        onClick={() => {
          if (!busy) onClose();
        }}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-line-strong bg-surface p-6 shadow-pop">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close confirmation"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50"
        >
          <X className="h-4 w-4" weight="bold" aria-hidden="true" />
        </button>

        <h2
          id="borrow-confirm-title"
          className="pr-8 font-display text-2xl font-bold tracking-tight text-ink"
        >
          {book.isHeldCopy ? 'Borrow your reserved copy' : 'Confirm borrow'}
        </h2>

        <div className="mt-5 flex items-start gap-4 border-y border-line py-4">
          <BookCover
            title={book.title}
            authors={book.authors}
            coverUrl={book.coverUrl}
            size="sm"
          />
          <div className="min-w-0">
            <p className="font-display text-lg font-bold leading-snug text-ink">{book.title}</p>
            <p className="mt-1 text-sm text-ink-muted">
              {book.authors.join(', ') || 'Unknown author'}
            </p>
          </div>
        </div>

        <dl className="mt-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">Borrow date</dt>
            <dd className="font-semibold text-ink">{fmt(today)}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-muted">Due date ({loanDays}-day loan)</dt>
            <dd className="font-semibold text-primary">{fmt(dueDate)}</dd>
          </div>
        </dl>

        <p className="mt-4 rounded-md border border-line bg-bg/70 px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
          Max {maxLoans} active loans · {maxRenewals} renewals when no waitlist exists · $
          {finePerDay.toFixed(2)}/day overdue fine. Exact due date is confirmed on checkout.
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" size="sm" isLoading={busy} onClick={onConfirm}>
            Confirm borrow
          </Button>
        </div>
      </div>
    </div>
  );
}
