'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, ShieldOff } from 'lucide-react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StatusChip, StatusTone } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

interface FineItem {
  id: string;
  amount: number;
  reason: 'overdue' | 'lost' | 'damaged';
  status: 'unpaid' | 'paid' | 'waived';
  waiveReason: string | null;
  createdAt: string;
  paidAt: string | null;
  bookTitle: string | null;
  copyBarcode: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    memberProfile: { memberNo: string } | null;
  };
}

const fineTone: Record<string, StatusTone> = {
  unpaid: 'overdue',
  paid: 'available',
  waived: 'neutral',
};

export default function FinesPage() {
  const { user, isLoading: authLoading } = useAuth();
  const isStaff = user?.role === 'librarian' || user?.role === 'admin';
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [waiveTarget, setWaiveTarget] = useState<FineItem | null>(null);
  const [waiveReason, setWaiveReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const { data, isLoading, isError } = useQuery({
    queryKey: ['fines', statusFilter],
    queryFn: async () => {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      return (await apiRequest<{ items: FineItem[]; unpaidTotal: number }>(`/fines${qs}`)).data;
    },
    enabled: Boolean(user),
  });

  const handlePay = async (fine: FineItem) => {
    if (!window.confirm(`Record desk payment of $${fine.amount.toFixed(2)} for ${fine.user.name}?`)) {
      return;
    }
    setFeedback(null);
    setBusyId(fine.id);
    try {
      await apiRequest(`/fines/${fine.id}/pay`, { method: 'POST' });
      setFeedback({ tone: 'success', text: `Fine of $${fine.amount.toFixed(2)} marked as paid.` });
      queryClient.invalidateQueries({ queryKey: ['fines'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to record payment.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleWaiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waiveTarget) return;
    setFeedback(null);
    setBusyId(waiveTarget.id);
    try {
      await apiRequest(`/fines/${waiveTarget.id}/waive`, {
        method: 'POST',
        body: JSON.stringify({ reason: waiveReason.trim() }),
      });
      setFeedback({
        tone: 'success',
        text: `Fine of $${waiveTarget.amount.toFixed(2)} waived and recorded in the audit log.`,
      });
      setWaiveTarget(null);
      setWaiveReason('');
      queryClient.invalidateQueries({ queryKey: ['fines'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to waive fine.',
      });
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <p className="text-sm text-ink-muted">Loading fines...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <Alert tone="info">
          <Link href="/login" className="font-semibold underline">
            Sign in
          </Link>{' '}
          to view your fines balance.
        </Alert>
      </div>
    );
  }

  const items = data?.items ?? [];
  const unpaidTotal = data?.unpaidTotal ?? 0;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="font-serif text-xl font-semibold text-ink-primary">Fines &amp; Payments</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {isStaff
              ? 'Record cash payments at the desk or waive fines with a written reason.'
              : 'Borrowing is blocked while unpaid fines exceed the library threshold ($10.00).'}
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="rounded-md border border-border-subtle bg-bg-surface px-4 py-2 text-right">
            <span className="block text-xs text-ink-muted">Unpaid balance</span>
            <span
              className={`font-mono text-lg font-semibold ${
                unpaidTotal > 0 ? 'text-status-overdue-fg' : 'text-ink-primary'
              }`}
            >
              ${unpaidTotal.toFixed(2)}
            </span>
          </div>
          <select
            aria-label="Filter fines by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] rounded-md border border-border-default bg-bg-surface px-3 text-sm text-ink-primary"
          >
            <option value="">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
          </select>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {waiveTarget && (
          <form
            onSubmit={handleWaiveSubmit}
            className="rounded-md border border-border-strong bg-bg-surface p-5 shadow-raised"
          >
            <h2 className="font-serif text-lg font-semibold text-ink-primary">
              Waive ${waiveTarget.amount.toFixed(2)} fine for {waiveTarget.user.name}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              A written reason is required and will be stored in the staff audit log.
            </p>
            <div className="mt-3">
              <label htmlFor="waive-reason-input" className="block text-sm font-medium text-ink-primary">
                Written reason
              </label>
              <textarea
                id="waive-reason-input"
                required
                minLength={5}
                rows={3}
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                placeholder="e.g. Patron returned item during library closure; fee waived per branch policy."
                className="mt-1 w-full rounded-md border border-border-default bg-bg-canvas p-3 text-sm text-ink-primary focus:border-brand-primary focus:bg-bg-surface focus:outline-none focus:shadow-focus"
              />
            </div>
            <div className="mt-3 flex gap-2">
              <Button type="submit" size="sm" isLoading={busyId === waiveTarget.id}>
                Confirm waiver
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setWaiveTarget(null);
                  setWaiveReason('');
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {isLoading ? (
          <p className="text-sm text-ink-muted">Loading fine records...</p>
        ) : isError ? (
          <Alert tone="error">Could not load fines. Please refresh.</Alert>
        ) : items.length === 0 ? (
          <div className="rounded-md border border-border-subtle bg-bg-surface p-6">
            <p className="text-sm text-ink-secondary">No fines matching the selected filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  {isStaff && <th className="px-4 py-3">Member</th>}
                  <th className="px-4 py-3">Item / Reason</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Notes</th>
                  {isStaff && <th className="px-4 py-3 text-right">Desk Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {items.map((fine) => (
                  <tr key={fine.id}>
                    {isStaff && (
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink-primary">{fine.user.name}</p>
                        <p className="font-mono text-xs text-ink-muted">
                          {fine.user.memberProfile?.memberNo ?? fine.user.email}
                        </p>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-primary">
                        {fine.bookTitle ?? 'Account charge'}
                      </p>
                      <p className="text-xs capitalize text-ink-muted">
                        {fine.reason}
                        {fine.copyBarcode ? ` · ${fine.copyBarcode}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-ink-primary">
                      ${fine.amount.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusChip tone={fineTone[fine.status]} label={fine.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">
                      {fine.status === 'waived' && fine.waiveReason
                        ? `Waived: ${fine.waiveReason}`
                        : fine.status === 'paid' && fine.paidAt
                          ? `Paid ${new Date(fine.paidAt).toLocaleDateString('en-GB')}`
                          : 'Payable at circulation desk'}
                    </td>
                    {isStaff && (
                      <td className="px-4 py-3 text-right">
                        {fine.status === 'unpaid' && (
                          <div className="inline-flex gap-2">
                            <Button
                              size="sm"
                              isLoading={busyId === fine.id}
                              onClick={() => handlePay(fine)}
                            >
                              <Banknote className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              Mark paid
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setWaiveTarget(fine)}
                            >
                              <ShieldOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              Waive
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
