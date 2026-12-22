'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Money, Prohibit, Receipt } from '@phosphor-icons/react';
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
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <Alert tone="info">
          <Link href="/login" className="body-4 underline">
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
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h1 className="heading-3 text-txt-primary">Fines &amp; Payments</h1>
          <p className="mt-1 body-6 text-txt-secondary">
            {isStaff
              ? 'Record cash payments at the desk or waive fines with a written reason.'
              : 'Borrowing is blocked while unpaid fines exceed the library threshold ($10.00).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="surface-card px-4 py-2 text-right">
            <span className="block caption-5 text-txt-tertiary">Unpaid balance</span>
            <span
              className={`data-mono title-2 ${
                unpaidTotal > 0 ? 'text-txt-error' : 'text-txt-primary'
              }`}
            >
              ${unpaidTotal.toFixed(2)}
            </span>
          </div>
          <select
            aria-label="Filter fines by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] rounded-lg border border-line-secondary bg-surface-primary px-3 body-6 text-txt-primary transition-colors duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
          >
            <option value="">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
          </select>
        </div>
      </div>

      <div className="divider-h" />

      <div className="mt-6 space-y-4">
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
            className="surface-card space-y-4 p-6 shadow-raised"
          >
            <div>
              <h2 className="heading-6 text-txt-primary">
                Waive ${waiveTarget.amount.toFixed(2)} fine for {waiveTarget.user.name}
              </h2>
              <p className="mt-1 body-6 text-txt-secondary">
                A written reason is required and will be stored in the staff audit log.
              </p>
            </div>
            <div>
              <label htmlFor="waive-reason-input" className="block body-5 text-txt-primary">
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
                className="mt-2 w-full rounded-lg border border-line-secondary bg-surface-primary p-3 body-6 text-txt-primary placeholder:text-txt-tertiary transition-colors duration-300 ease-curve hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" isLoading={busyId === waiveTarget.id}>
                Confirm waiver
              </Button>
              <Button
                type="button"
                variant="tertiary"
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
          <Alert tone="error">Could not load fines. Refresh the page to retry.</Alert>
        ) : items.length === 0 ? (
          <div className="surface-card flex flex-col items-start gap-3 p-8">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface-secondary text-ico-subtle">
              <Receipt className="h-5 w-5" weight="regular" aria-hidden="true" />
            </span>
            <p className="title-3 text-txt-primary">No fines matching the selected filter</p>
            <p className="body-6 text-txt-secondary">
              Any overdue, lost, or damaged item charges appear in this ledger.
            </p>
          </div>
        ) : (
          <div className="surface-card overflow-x-auto">
            <table className="data-table w-full border-collapse text-left body-6">
              <thead>
                <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
                  {isStaff && <th className="px-4 py-3">Member</th>}
                  <th className="px-4 py-3">Item and reason</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Notes</th>
                  {isStaff && <th className="px-4 py-3 text-right">Desk action</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((fine) => (
                  <tr
                    key={fine.id}
                    className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
                  >
                    {isStaff && (
                      <td className="px-4 py-3">
                        <p className="body-5 text-txt-primary">{fine.user.name}</p>
                        <p className="data-mono caption-5 text-txt-tertiary">
                          {fine.user.memberProfile?.memberNo ?? fine.user.email}
                        </p>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <p className="body-5 text-txt-primary">
                        {fine.bookTitle ?? 'Account charge'}
                      </p>
                      <p className="caption-5 capitalize text-txt-tertiary">
                        {fine.reason}
                        {fine.copyBarcode ? ` · ${fine.copyBarcode}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 data-mono body-4 text-txt-primary">
                      ${fine.amount.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusChip tone={fineTone[fine.status]} label={fine.status} />
                    </td>
                    <td className="px-4 py-3 caption-5 text-txt-secondary">
                      {fine.status === 'waived' && fine.waiveReason
                        ? `Waived: ${fine.waiveReason}`
                        : fine.status === 'paid' && fine.paidAt
                          ? `Paid ${new Date(fine.paidAt).toLocaleDateString('en-GB')}`
                          : 'Payable at circulation desk'}
                    </td>
                    {isStaff && (
                      <td className="px-4 py-3 text-right">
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
                              variant="tertiary"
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
