'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, Keyboard, Printer } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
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
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!user || (user.role !== 'librarian' && user.role !== 'admin')) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <Alert tone="error" title="Staff access required">
          The Circulation Desk is restricted to librarians and administrators.{' '}
          <Link href="/login" className="body-4 underline">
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
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div>
          <h1 className="heading-3 text-txt-primary">Circulation Desk</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 caption-5 text-txt-tertiary">
            <Keyboard className="h-4 w-4 shrink-0" weight="regular" aria-hidden="true" />
            <span>Shortcuts: Alt+1 Issue copy · Alt+2 Return copy · Enter to submit</span>
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-line-primary bg-surface-primary p-1">
          <button
            type="button"
            onClick={() => setMode('issue')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3 py-2 button-sm transition-[background-color,color,transform] duration-300 ease-curve active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${
              mode === 'issue'
                ? 'bg-action-primary text-txt-on-primary'
                : 'text-txt-secondary hover:bg-surface-secondary hover:text-txt-primary'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" weight="regular" aria-hidden="true" />
            Issue copy (Alt+1)
          </button>
          <button
            type="button"
            onClick={() => setMode('return')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3 py-2 button-sm transition-[background-color,color,transform] duration-300 ease-curve active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${
              mode === 'return'
                ? 'bg-action-primary text-txt-on-primary'
                : 'text-txt-secondary hover:bg-surface-secondary hover:text-txt-primary'
            }`}
          >
            <ArrowDownLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
            Return copy (Alt+2)
          </button>
        </div>
      </div>

      <div className="divider-h" />

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left operational terminal */}
        <section className="space-y-6 lg:col-span-7">
          {statusMessage && (
            <Alert tone={statusMessage.tone} title={statusMessage.title}>
              {statusMessage.detail}
            </Alert>
          )}

          {mode === 'issue' ? (
            <form onSubmit={handleIssue} className="surface-card space-y-6 p-6 shadow-card">
              <div>
                <h2 className="heading-6 text-txt-primary">Issue physical copy</h2>
                <p className="mt-1 body-6 text-txt-secondary">
                  Scan or enter the patron member number and copy barcode. Eligibility rules are
                  checked automatically inside a database transaction.
                </p>
              </div>

              <div>
                <label htmlFor="desk-member-no" className="block body-4 text-txt-primary">
                  Member number
                </label>
                <input
                  ref={memberInputRef}
                  id="desk-member-no"
                  type="text"
                  required
                  value={memberNo}
                  onChange={(e) => setMemberNo(e.target.value)}
                  placeholder="e.g. MEM-2025-0001"
                  className="mt-2 min-h-[48px] w-full rounded-lg border border-line-secondary bg-surface-canvas px-4 data-mono text-lg text-txt-primary placeholder:text-txt-tertiary transition-[background-color,border-color,color] duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:bg-surface-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                />
              </div>

              <div>
                <label htmlFor="desk-issue-barcode" className="block body-4 text-txt-primary">
                  Copy barcode
                </label>
                <input
                  ref={issueBarcodeRef}
                  id="desk-issue-barcode"
                  type="text"
                  required
                  value={issueBarcode}
                  onChange={(e) => setIssueBarcode(e.target.value)}
                  placeholder="e.g. AOML-001001"
                  className="mt-2 min-h-[48px] w-full rounded-lg border border-line-secondary bg-surface-canvas px-4 data-mono text-lg text-txt-primary placeholder:text-txt-tertiary transition-[background-color,border-color,color] duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:bg-surface-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="submit" size="lg" isLoading={submitting}>
                  Issue copy
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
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
            <form onSubmit={handleReturn} className="surface-card space-y-6 p-6 shadow-card">
              <div>
                <h2 className="heading-6 text-txt-primary">Return physical copy</h2>
                <p className="mt-1 body-6 text-txt-secondary">
                  Scan or enter the returning copy barcode. Overdue fines and waiting reservation
                  holds are processed automatically.
                </p>
              </div>

              <div>
                <label htmlFor="desk-return-barcode" className="block body-4 text-txt-primary">
                  Copy barcode
                </label>
                <input
                  ref={returnBarcodeRef}
                  id="desk-return-barcode"
                  type="text"
                  required
                  value={returnBarcode}
                  onChange={(e) => setReturnBarcode(e.target.value)}
                  placeholder="e.g. AOML-001001"
                  className="mt-2 min-h-[48px] w-full rounded-lg border border-line-secondary bg-surface-canvas px-4 data-mono text-lg text-txt-primary placeholder:text-txt-tertiary transition-[background-color,border-color,color] duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:bg-surface-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                />
              </div>

              <Button type="submit" size="lg" isLoading={submitting}>
                Check in copy
              </Button>
            </form>
          )}
        </section>

        {/* Right live session receipt tape */}
        <aside className="lg:col-span-5">
          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="inline-flex items-center gap-2 title-4 text-txt-primary">
                <Printer className="h-4 w-4 text-ico-subtle" weight="regular" aria-hidden="true" />
                Session receipts ({receipts.length})
              </span>
              {receipts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReceipts([])}
                  className="inline-flex min-h-[44px] items-center rounded-lg px-2 caption-3 text-txt-tertiary transition-colors duration-300 ease-curve hover:bg-surface-secondary hover:text-txt-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                >
                  Clear tape
                </button>
              )}
            </div>
            <div className="divider-h" />

            {receipts.length === 0 ? (
              <p className="px-4 py-8 body-6 text-txt-tertiary">
                Completed checkouts and returns from this desk session appear here immediately.
              </p>
            ) : (
              <ul className="p-2">
                {receipts.map((rec, idx) => (
                  <React.Fragment key={rec.id}>
                    {idx > 0 && <div className="divider-h my-1" />}
                    <li className="rounded-lg p-3 body-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusChip
                          tone={rec.tone}
                          label={rec.action === 'issue' ? 'Issued' : 'Returned'}
                        />
                        <span className="data-mono caption-5 text-txt-tertiary">
                          {rec.barcode} · {rec.timestamp}
                        </span>
                      </div>
                      <p className="mt-2 title-3 text-txt-primary">{rec.bookTitle}</p>
                      <p className="caption-5 text-txt-secondary">{rec.memberLabel}</p>
                      <p className="mt-1 caption-2 text-txt-primary">{rec.detail}</p>
                    </li>
                  </React.Fragment>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
