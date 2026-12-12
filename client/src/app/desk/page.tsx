'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, Printer, Keyboard } from 'lucide-react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { StatusChip } from '@/components/ui/StatusChip';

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

  // Keyboard shortcuts: Alt+1 Issue, Alt+2 Return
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
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <p className="text-sm text-ink-muted">Loading Circulation Desk...</p>
      </div>
    );
  }

  if (!user || (user.role !== 'librarian' && user.role !== 'admin')) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <Alert tone="error" title="Staff access required">
          The Circulation Desk is restricted to librarians and administrators.{' '}
          <Link href="/login" className="underline">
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

      // Clear only barcode so librarian can rapidly check out another book to the same patron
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
          `Returned ${res.data.overdueDays} ${res.data.overdueDays === 1 ? 'day' : 'days'} late — overdue fine of $${res.data.fine.amount.toFixed(2)} recorded.`,
        );
      }
      if (res.data.heldForNextMember) {
        tone = 'warning';
        chipTone = 'dueSoon';
        parts.push(
          `Place on Hold Shelf for ${res.data.heldForNextMember.memberName} (notified).`,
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
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <h1 className="font-serif text-xl font-semibold text-ink-primary">Circulation Desk</h1>
          <p className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
            <Keyboard className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Keyboard shortcuts: Alt+1 Issue copy · Alt+2 Return copy · Enter to submit</span>
          </p>
        </div>

        <div className="inline-flex rounded-md border border-border-default bg-bg-surface p-1">
          <button
            type="button"
            onClick={() => setMode('issue')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-sm px-4 text-sm font-medium transition-colors duration-fast ${
              mode === 'issue'
                ? 'bg-brand-primary text-ink-inverse'
                : 'text-ink-secondary hover:bg-bg-subtle'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Issue Copy (Alt+1)
          </button>
          <button
            type="button"
            onClick={() => setMode('return')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-sm px-4 text-sm font-medium transition-colors duration-fast ${
              mode === 'return'
                ? 'bg-brand-primary text-ink-inverse'
                : 'text-ink-secondary hover:bg-bg-subtle'
            }`}
          >
            <ArrowDownLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Return Copy (Alt+2)
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left operational terminal (7 cols) */}
        <section className="space-y-5 lg:col-span-7">
          {statusMessage && (
            <Alert tone={statusMessage.tone} title={statusMessage.title}>
              {statusMessage.detail}
            </Alert>
          )}

          {mode === 'issue' ? (
            <form
              onSubmit={handleIssue}
              className="space-y-5 rounded-md border border-border-default bg-bg-surface p-6 shadow-card"
            >
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink-primary">
                  Issue Physical Copy
                </h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  Scan or enter the patron&apos;s member number and copy barcode. Eligibility rules
                  are checked automatically inside a database transaction.
                </p>
              </div>

              <div>
                <label htmlFor="desk-member-no" className="block text-sm font-semibold text-ink-primary">
                  Member Number
                </label>
                <input
                  ref={memberInputRef}
                  id="desk-member-no"
                  type="text"
                  required
                  value={memberNo}
                  onChange={(e) => setMemberNo(e.target.value)}
                  placeholder="e.g. MEM-2025-0001"
                  className="mt-1.5 min-h-[52px] w-full rounded-md border border-border-default bg-bg-canvas px-4 font-mono text-lg text-ink-primary placeholder:text-ink-muted focus:border-brand-primary focus:bg-bg-surface focus:outline-none focus:shadow-focus"
                />
              </div>

              <div>
                <label htmlFor="desk-issue-barcode" className="block text-sm font-semibold text-ink-primary">
                  Copy Barcode
                </label>
                <input
                  ref={issueBarcodeRef}
                  id="desk-issue-barcode"
                  type="text"
                  required
                  value={issueBarcode}
                  onChange={(e) => setIssueBarcode(e.target.value)}
                  placeholder="e.g. AOML-001001"
                  className="mt-1.5 min-h-[52px] w-full rounded-md border border-border-default bg-bg-canvas px-4 font-mono text-lg text-ink-primary placeholder:text-ink-muted focus:border-brand-primary focus:bg-bg-surface focus:outline-none focus:shadow-focus"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="submit" size="lg" isLoading={submitting}>
                  Issue Copy
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => {
                    setMemberNo('');
                    setIssueBarcode('');
                    setStatusMessage(null);
                    memberInputRef.current?.focus();
                  }}
                >
                  Clear Patron
                </Button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleReturn}
              className="space-y-5 rounded-md border border-border-default bg-bg-surface p-6 shadow-card"
            >
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink-primary">
                  Return Physical Copy
                </h2>
                <p className="mt-1 text-sm text-ink-secondary">
                  Scan or enter the returning copy barcode. Overdue fines and waiting reservation
                  holds are processed automatically.
                </p>
              </div>

              <div>
                <label htmlFor="desk-return-barcode" className="block text-sm font-semibold text-ink-primary">
                  Copy Barcode
                </label>
                <input
                  ref={returnBarcodeRef}
                  id="desk-return-barcode"
                  type="text"
                  required
                  value={returnBarcode}
                  onChange={(e) => setReturnBarcode(e.target.value)}
                  placeholder="e.g. AOML-001001"
                  className="mt-1.5 min-h-[52px] w-full rounded-md border border-border-default bg-bg-canvas px-4 font-mono text-lg text-ink-primary placeholder:text-ink-muted focus:border-brand-primary focus:bg-bg-surface focus:outline-none focus:shadow-focus"
                />
              </div>

              <Button type="submit" size="lg" isLoading={submitting}>
                Check In Copy
              </Button>
            </form>
          )}
        </section>

        {/* Right live session receipt tape (5 cols) */}
        <aside className="lg:col-span-5">
          <div className="rounded-md border border-border-subtle bg-bg-surface">
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-primary">
                <Printer className="h-4 w-4 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                Session Receipts ({receipts.length})
              </span>
              {receipts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReceipts([])}
                  className="text-xs font-medium text-ink-muted hover:text-ink-primary"
                >
                  Clear tape
                </button>
              )}
            </div>

            {receipts.length === 0 ? (
              <p className="px-5 py-8 text-sm text-ink-muted">
                Completed checkouts and returns from this desk session appear here immediately.
              </p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {receipts.map((rec) => (
                  <li key={rec.id} className="px-5 py-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <StatusChip
                        tone={rec.tone}
                        label={rec.action === 'issue' ? 'Issued' : 'Returned'}
                      />
                      <span className="font-mono text-xs text-ink-muted">
                        {rec.barcode} · {rec.timestamp}
                      </span>
                    </div>
                    <p className="mt-1.5 font-serif font-semibold text-ink-primary">
                      {rec.bookTitle}
                    </p>
                    <p className="text-xs text-ink-secondary">{rec.memberLabel}</p>
                    <p className="mt-1 text-xs text-ink-primary">{rec.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
