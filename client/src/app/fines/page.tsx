'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Money, Prohibit } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StatusChip, StatusTone } from '@/components/ui/StatusChip';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ConfirmBar } from '@/components/ui/ConfirmBar';
import { PageHeaderSkeleton, TableSkeleton } from '@/components/ui/Skeleton';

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
  const [payTarget, setPayTarget] = useState<FineItem | null>(null);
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

  const handlePayConfirm = async () => {
    if (!payTarget) return;
    setFeedback(null);
    setBusyId(payTarget.id);
    try {
      await apiRequest(`/fines/${payTarget.id}/pay`, { method: 'POST' });
      setFeedback({
        tone: 'success',
        text: `Fine of $${payTarget.amount.toFixed(2)} marked as paid.`,
      });
      setPayTarget(null);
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
        text: `Fine of $${waiveTarget.amount.toFixed(2)} waived and logged.`,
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
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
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
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      {/* Balance first header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Fines
          </h1>
          <p className="mt-1 text-base text-ink-muted">
            Unpaid balance:{' '}
            <span
              className={`font-display text-2xl font-bold num-tabular ${
                unpaidTotal > 0 ? 'text-danger' : 'text-ink'
              }`}
            >
              ${unpaidTotal.toFixed(2)}
            </span>
          </p>
        </div>

        <select
          aria-label="Filter fines by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[44px] rounded-md border border-line-strong bg-bg px-3 text-sm text-ink"
        >
          <option value="">All statuses</option>
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid</option>
          <option value="waived">Waived</option>
        </select>
      </div>

      {!isStaff && (
        <p className="mt-4 text-sm text-ink-muted">
          Borrowing pauses while unpaid fines exceed $10.00. Pay at the circulation desk.
        </p>
      )}

      <div className="mt-6 space-y-5">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {payTarget && (
          <ConfirmBar
            tone="warning"
            title={`Record payment of $${payTarget.amount.toFixed(2)}`}
            description={`Confirm desk payment received from ${payTarget.user.name}.`}
            confirmLabel="Confirm payment"
            isLoading={busyId === payTarget.id}
            onConfirm={handlePayConfirm}
            onCancel={() => setPayTarget(null)}
          />
        )}

        {waiveTarget && (
          <form
            onSubmit={handleWaiveSubmit}
            className="space-y-4 rounded-md border border-line-strong bg-surface p-5"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-ink">
                Waive ${waiveTarget.amount.toFixed(2)} fine for {waiveTarget.user.name}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Enter a written reason for the permanent staff audit log.
              </p>
            </div>
            <div>
              <label htmlFor="waive-reason-input" className="block text-sm font-semibold text-ink">
                Written reason
              </label>
              <textarea
                id="waive-reason-input"
                required
                minLength={5}
                rows={3}
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                placeholder="Reason for waiving this charge"
                className="mt-1.5 w-full rounded-md border border-line-strong bg-bg p-3 text-sm text-ink placeholder:text-ink-muted"
              />
            </div>
            <div className="flex flex-wrap gap-2">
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
          <TableSkeleton rows={4} columns={isStaff ? 6 : 4} />
        ) : isError ? (
          <Alert tone="error">Could not load fines. Refresh to retry.</Alert>
        ) : items.length === 0 ? (
          <div className="border-y border-line py-10">
            <p className="text-base text-ink-muted">No fines match this filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full border-collapse text-left text-sm">
              <thead>
                <tr className="font-semibold text-ink-muted">
                  {isStaff && <th className="py-3 pr-4">Member</th>}
                  <th className="py-3 pr-4">Item and reason</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Notes</th>
                  {isStaff && <th className="py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((fine) => (
                  <tr key={fine.id} className="hover:bg-surface">
                    {isStaff && (
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-ink">{fine.user.name}</p>
                        <p className="text-xs text-ink-muted num-tabular">
                          {fine.user.memberProfile?.memberNo ?? fine.user.email}
                        </p>
                      </td>
                    )}
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-ink">
                        {fine.bookTitle ?? 'Account charge'}
                      </p>
                      <p className="text-xs capitalize text-ink-muted">
                        {fine.reason}
                        {fine.copyBarcode ? ` · ${fine.copyBarcode}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 font-bold text-ink num-tabular">
                      ${fine.amount.toFixed(2)}
                    </td>
                    <td className="py-3.5 pr-4">
                      <StatusChip tone={fineTone[fine.status]} label={fine.status} />
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-ink-muted">
                      {fine.status === 'waived' && fine.waiveReason
                        ? `Waived: ${fine.waiveReason}`
                        : fine.status === 'paid' && fine.paidAt
                          ? `Paid ${new Date(fine.paidAt).toLocaleDateString('en-GB')}`
                          : 'Payable at desk'}
                    </td>
                    {isStaff && (
                      <td className="py-3.5 text-right">
                        {fine.status === 'unpaid' && (
                          <div className="inline-flex flex-wrap justify-end gap-2">
                            <Button
                              size="sm"
                              isLoading={busyId === fine.id}
                              onClick={() => {
                                setWaiveTarget(null);
                                setPayTarget(fine);
                              }}
                            >
                              <Money className="h-4 w-4" weight="regular" aria-hidden="true" />
                              Mark paid
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setPayTarget(null);
                                setWaiveTarget(fine);
                              }}
                            >
                              <Prohibit className="h-4 w-4" weight="regular" aria-hidden="true" />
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
