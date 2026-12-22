'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StaffShell } from '@/components/layout/StaffShell';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { StatusChip } from '@/components/ui/StatusChip';
import { PageHeaderSkeleton } from '@/components/ui/Skeleton';

interface DeskReceipt {
  id: string;
  action: 'issue' | 'return';
  timestamp: string;
  bookTitle: string;
  barcode: string;
  memberLabel: string;
  detail: string;
  tone: 'available' | 'dueSoon' | 'overdue';
}

export default function CirculationDeskPage() {
  const { user, isLoading } = useAuth();
  const [mode, setMode] = useState<'issue' | 'return'>('issue');

  const [memberNo, setMemberNo] = useState('');
  const [issueBarcode, setIssueBarcode] = useState('');
  const [returnBarcode, setReturnBarcode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [statusMessage, setStatusMessage] = useState<{
    tone: 'success' | 'error' | 'warning';
    title: string;
    detail: string;
  } | null>(null);
  const [receipts, setReceipts] = useState<DeskReceipt[]>([]);

  const memberInputRef = useRef<HTMLInputElement>(null);
  const issueBarcodeRef = useRef<HTMLInputElement>(null);
  const returnBarcodeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key === '1') {
        e.preventDefault();
        setMode('issue');
        setTimeout(() => memberInputRef.current?.focus(), 0);
      } else if (e.altKey && e.key === '2') {
        e.preventDefault();
        setMode('return');
        setTimeout(() => returnBarcodeRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (mode === 'issue') memberInputRef.current?.focus();
    else returnBarcodeRef.current?.focus();
  }, [mode]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!user || (user.role !== 'librarian' && user.role !== 'admin')) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <Alert tone="error" title="Staff access required">
          The circulation desk is restricted to librarians and administrators.{' '}
          <Link href="/login" className="font-semibold underline">
            Sign in with a staff account
          </Link>
          .
        </Alert>
      </div>
    );
  }

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        id: string;
        dueAt: string;
        copy: { barcode: string; book: { title: string } };
        user: { name: string; memberProfile: { memberNo: string } | null };
      }>('/loans', {
        method: 'POST',
        body: JSON.stringify({
          memberNo: memberNo.trim(),
          barcode: issueBarcode.trim(),
        }),
      });

      const dueStr = new Date(res.data.dueAt).toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });

      setStatusMessage({
        tone: 'success',
        title: `Issued: ${res.data.copy.book.title}`,
        detail: `Checked out to ${res.data.user.name} (${res.data.user.memberProfile?.memberNo ?? memberNo}). Due ${dueStr}.`,
      });

      setReceipts((prev) => [
        {
          id: res.data.id,
          action: 'issue',
          timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
          bookTitle: res.data.copy.book.title,
          barcode: res.data.copy.barcode,
          memberLabel: `${res.data.user.name} (${res.data.user.memberProfile?.memberNo ?? ''})`,
          detail: `Due ${dueStr}`,
          tone: 'available',
        },
        ...prev,
      ]);

      setIssueBarcode('');
      issueBarcodeRef.current?.focus();
    } catch (err) {
      setStatusMessage({
        tone: 'error',
        title: 'Issue blocked',
        detail: err instanceof ApiClientError ? err.message : 'Unable to complete checkout.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        loan: {
          id: string;
          copy: { barcode: string; shelfLocation: string; book: { title: string } };
          user: { name: string; memberProfile: { memberNo: string } | null };
        };
        overdueDays: number;
        fine: { amount: number } | null;
        heldForNextMember: { memberName: string; expiresAt: string } | null;
      }>('/loans/return-by-barcode', {
        method: 'POST',
        body: JSON.stringify({ barcode: returnBarcode.trim() }),
      });

      const parts: string[] = [`Reshelve at ${res.data.loan.copy.shelfLocation}.`];
      let tone: 'success' | 'warning' = 'success';
      let chipTone: 'available' | 'dueSoon' | 'overdue' = 'available';

      if (res.data.fine) {
        tone = 'warning';
        chipTone = 'overdue';
        parts.unshift(
          `Returned ${res.data.overdueDays} ${res.data.overdueDays === 1 ? 'day' : 'days'} late. Overdue fine of $${res.data.fine.amount.toFixed(2)} recorded.`,
        );
      }
      if (res.data.heldForNextMember) {
        tone = 'warning';
        chipTone = 'dueSoon';
        parts.push(
          `Place on hold shelf for ${res.data.heldForNextMember.memberName} (notified).`,
        );
      }

      setStatusMessage({
        tone,
        title: `Returned: ${res.data.loan.copy.book.title}`,
        detail: parts.join(' '),
      });

      setReceipts((prev) => [
        {
          id: `${res.data.loan.id}-ret`,
          action: 'return',
          timestamp: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
          bookTitle: res.data.loan.copy.book.title,
          barcode: res.data.loan.copy.barcode,
          memberLabel: `${res.data.loan.user.name}`,
          detail: parts.join(' '),
          tone: chipTone,
        },
        ...prev,
      ]);

      setReturnBarcode('');
      returnBarcodeRef.current?.focus();
    } catch (err) {
      setStatusMessage({
        tone: 'error',
        title: 'Return failed',
        detail: err instanceof ApiClientError ? err.message : 'Unable to complete return.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StaffShell>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Circulation Desk
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Shortcuts: Alt+1 Issue copy · Alt+2 Return copy · Enter to submit
          </p>
        </div>

        {/* Mode switcher as underline tabs (only one main button in form area) */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('issue')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 border-b-2 px-3 text-sm font-semibold transition-colors ${
              mode === 'issue'
                ? 'border-primary text-ink dark:border-accent'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" weight="regular" aria-hidden="true" />
            Issue copy (Alt+1)
          </button>
          <button
            type="button"
            onClick={() => setMode('return')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 border-b-2 px-3 text-sm font-semibold transition-colors ${
              mode === 'return'
                ? 'border-primary text-ink dark:border-accent'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <ArrowDownLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
            Return copy (Alt+2)
          </button>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-10 xl:grid-cols-12">
        <section className="space-y-5 xl:col-span-7">
          {statusMessage && (
            <Alert tone={statusMessage.tone} title={statusMessage.title}>
              {statusMessage.detail}
            </Alert>
          )}

          {mode === 'issue' ? (
            <form onSubmit={handleIssue} className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">Issue physical copy</h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Scan or type the patron member number and copy barcode.
                </p>
              </div>

              <div>
                <label htmlFor="desk-member-no" className="block text-sm font-semibold text-ink">
                  Member number
                </label>
                <input
                  ref={memberInputRef}
                  id="desk-member-no"
                  type="text"
                  required
                  value={memberNo}
                  onChange={(e) => setMemberNo(e.target.value)}
                  placeholder="MEM-2025-0001"
                  className="mt-1.5 h-12 w-full rounded-md border border-line-strong bg-bg px-4 text-lg font-medium text-ink placeholder:text-ink-muted num-tabular focus-visible:border-primary"
                />
              </div>

              <div>
                <label htmlFor="desk-issue-barcode" className="block text-sm font-semibold text-ink">
                  Copy barcode
                </label>
                <input
                  ref={issueBarcodeRef}
                  id="desk-issue-barcode"
                  type="text"
                  required
                  value={issueBarcode}
                  onChange={(e) => setIssueBarcode(e.target.value)}
                  placeholder="AOML-001001"
                  className="mt-1.5 h-12 w-full rounded-md border border-line-strong bg-bg px-4 text-lg font-medium text-ink placeholder:text-ink-muted num-tabular focus-visible:border-primary"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="submit" size="lg" isLoading={submitting}>
                  Issue copy
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  onClick={() => {
                    setMemberNo('');
                    setIssueBarcode('');
                    setStatusMessage(null);
                    memberInputRef.current?.focus();
                  }}
                >
                  Clear patron
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleReturn} className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">Return physical copy</h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Scan or type the returning barcode. Fines and holds update automatically.
                </p>
              </div>

              <div>
                <label htmlFor="desk-return-barcode" className="block text-sm font-semibold text-ink">
                  Copy barcode
                </label>
                <input
                  ref={returnBarcodeRef}
                  id="desk-return-barcode"
                  type="text"
                  required
                  value={returnBarcode}
                  onChange={(e) => setReturnBarcode(e.target.value)}
                  placeholder="AOML-001001"
                  className="mt-1.5 h-12 w-full rounded-md border border-line-strong bg-bg px-4 text-lg font-medium text-ink placeholder:text-ink-muted num-tabular focus-visible:border-primary"
                />
              </div>

              <Button type="submit" size="lg" isLoading={submitting}>
                Check in copy
              </Button>
            </form>
          )}
        </section>

        <aside className="xl:col-span-5 xl:border-l xl:border-line xl:pl-8">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="font-display text-lg font-bold text-ink">
              Session receipts ({receipts.length})
            </h2>
            {receipts.length > 0 && (
              <button
                type="button"
                onClick={() => setReceipts([])}
                className="text-sm font-semibold text-ink-muted hover:text-ink"
              >
                Clear tape
              </button>
            )}
          </div>

          {receipts.length === 0 ? (
            <p className="py-6 text-sm text-ink-muted">
              Completed checkouts and returns from this shift appear here.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {receipts.map((rec) => (
                <li key={rec.id} className="py-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusChip
                      tone={rec.tone}
                      label={rec.action === 'issue' ? 'Issued' : 'Returned'}
                    />
                    <span className="text-xs text-ink-muted num-tabular">
                      {rec.barcode} · {rec.timestamp}
                    </span>
                  </div>
                  <p className="mt-1.5 font-display text-base font-bold text-ink">
                    {rec.bookTitle}
                  </p>
                  <p className="text-ink-muted">{rec.memberLabel}</p>
                  <p className="mt-0.5 text-ink">{rec.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </StaffShell>
  );
}
