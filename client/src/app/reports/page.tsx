'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useAuth } from '@/components/providers';
import { apiRequest } from '@/lib/api';
import { Alert } from '@/components/ui/Alert';
import { StatusChip } from '@/components/ui/StatusChip';

type ReportTab = 'most-borrowed' | 'overdue' | 'active-members' | 'fines-collected' | 'inventory';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

const TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'most-borrowed', label: 'Most Borrowed' },
  { id: 'overdue', label: 'Overdue List' },
  { id: 'active-members', label: 'Active Members' },
  { id: 'fines-collected', label: 'Fines Collected' },
  { id: 'inventory', label: 'Inventory Status' },
];

export default function ReportsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const isStaff = user?.role === 'librarian' || user?.role === 'admin';
  const [tab, setTab] = useState<ReportTab>('most-borrowed');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['reports', tab],
    queryFn: async () => (await apiRequest<unknown>(`/reports/${tab}`)).data,
    enabled: isStaff,
  });

  if (authLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <p className="text-sm text-ink-muted">Loading reports...</p>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <Alert tone="error" title="Staff access required">
          Library reports are restricted to librarians and administrators.
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="font-serif text-xl font-semibold text-ink-primary">
            Library Reports &amp; Exports
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Live database reports with one-click CSV export for branch reviews.
          </p>
        </div>

        <a
          href={`${API_BASE}/reports/${tab}?format=csv`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-border-default bg-bg-surface px-4 text-sm font-medium text-ink-primary hover:bg-bg-subtle"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Export CSV
        </a>
      </div>

      <div role="tablist" aria-label="Report types" className="mt-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[44px] rounded-md border px-4 text-sm font-medium transition-colors duration-fast ${
              tab === t.id
                ? 'border-brand-primary bg-brand-primary text-ink-inverse'
                : 'border-border-default bg-bg-surface text-ink-secondary hover:bg-bg-subtle'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {isLoading ? (
          <p className="text-sm text-ink-muted">Generating report...</p>
        ) : isError ? (
          <Alert tone="error">Could not generate this report. Please retry.</Alert>
        ) : tab === 'most-borrowed' ? (
          <MostBorrowedTable rows={(data as Array<Record<string, unknown>>) ?? []} />
        ) : tab === 'overdue' ? (
          <OverdueTable rows={(data as Array<Record<string, unknown>>) ?? []} />
        ) : tab === 'active-members' ? (
          <ActiveMembersTable rows={(data as Array<Record<string, unknown>>) ?? []} />
        ) : tab === 'fines-collected' ? (
          <FinesReportView
            report={
              data as {
                totals: { paid: number; unpaid: number; waived: number };
                rows: Array<Record<string, unknown>>;
              }
            }
          />
        ) : (
          <InventoryView
            report={
              data as {
                totalTitles: number;
                archivedTitles: number;
                totalCopies: number;
                byStatus: Array<{ status: string; count: number }>;
              }
            }
          />
        )}
      </div>
    </div>
  );
}

function MostBorrowedTable({ rows }: { rows: Array<Record<string, unknown>> }) {
  if (rows.length === 0) return <p className="text-sm text-ink-muted">No borrowing records yet.</p>;
  return (
    <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <th className="px-4 py-3">Title</th>
            <th className="px-4 py-3">Authors</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">ISBN</th>
            <th className="px-4 py-3 text-right">Total Loans</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((r) => (
            <tr key={String(r.bookId)}>
              <td className="px-4 py-3 font-medium text-ink-primary">{String(r.title)}</td>
              <td className="px-4 py-3 text-ink-secondary">{String(r.authors)}</td>
              <td className="px-4 py-3 text-ink-secondary">{String(r.category)}</td>
              <td className="px-4 py-3 font-mono text-xs text-ink-muted">{String(r.isbn)}</td>
              <td className="px-4 py-3 text-right font-mono font-semibold text-ink-primary">
                {String(r.borrowCount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OverdueTable({ rows }: { rows: Array<Record<string, unknown>> }) {
  if (rows.length === 0)
    return <p className="text-sm text-ink-secondary">No overdue loans right now.</p>;
  return (
    <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <th className="px-4 py-3">Member</th>
            <th className="px-4 py-3">Title &amp; Barcode</th>
            <th className="px-4 py-3">Due Date</th>
            <th className="px-4 py-3 text-right">Days Late</th>
            <th className="px-4 py-3 text-right">Unpaid Fine</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((r) => (
            <tr key={String(r.loanId)}>
              <td className="px-4 py-3">
                <p className="font-medium text-ink-primary">{String(r.memberName)}</p>
                <p className="font-mono text-xs text-ink-muted">{String(r.memberNo)}</p>
              </td>
              <td className="px-4 py-3">
                <p className="text-ink-primary">{String(r.bookTitle)}</p>
                <p className="font-mono text-xs text-ink-muted">{String(r.barcode)}</p>
              </td>
              <td className="px-4 py-3 text-ink-secondary">
                {new Date(String(r.dueAt)).toLocaleDateString('en-GB')}
              </td>
              <td className="px-4 py-3 text-right font-mono font-semibold text-status-overdue-fg">
                {String(r.overdueDays)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-ink-primary">
                ${Number(r.unpaidFine).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ActiveMembersTable({ rows }: { rows: Array<Record<string, unknown>> }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <th className="px-4 py-3">Member No</th>
            <th className="px-4 py-3">Name</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Active Loans</th>
            <th className="px-4 py-3 text-right">Total Loans</th>
            <th className="px-4 py-3 text-right">Unpaid Fines</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((r) => (
            <tr key={String(r.userId)}>
              <td className="px-4 py-3 font-mono text-xs text-ink-primary">{String(r.memberNo)}</td>
              <td className="px-4 py-3">
                <p className="font-medium text-ink-primary">{String(r.name)}</p>
                <p className="text-xs text-ink-muted">{String(r.email)}</p>
              </td>
              <td className="px-4 py-3">
                <StatusChip
                  tone={r.status === 'active' ? 'available' : 'overdue'}
                  label={String(r.status)}
                />
              </td>
              <td className="px-4 py-3 text-right font-mono">{String(r.activeLoans)}</td>
              <td className="px-4 py-3 text-right font-mono">{String(r.totalLoans)}</td>
              <td className="px-4 py-3 text-right font-mono">
                ${Number(r.unpaidFines).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FinesReportView({
  report,
}: {
  report: {
    totals: { paid: number; unpaid: number; waived: number };
    rows: Array<Record<string, unknown>>;
  };
}) {
  if (!report) return null;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-border-subtle bg-bg-surface p-4">
          <p className="text-xs text-ink-muted">Collected (Paid)</p>
          <p className="mt-1 font-mono text-xl font-semibold text-status-available-fg">
            ${report.totals.paid.toFixed(2)}
          </p>
        </div>
        <div className="rounded-md border border-border-subtle bg-bg-surface p-4">
          <p className="text-xs text-ink-muted">Outstanding (Unpaid)</p>
          <p className="mt-1 font-mono text-xl font-semibold text-status-overdue-fg">
            ${report.totals.unpaid.toFixed(2)}
          </p>
        </div>
        <div className="rounded-md border border-border-subtle bg-bg-surface p-4">
          <p className="text-xs text-ink-muted">Waived</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink-primary">
            ${report.totals.waived.toFixed(2)}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Book / Reason</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {report.rows.map((r) => (
              <tr key={String(r.fineId)}>
                <td className="px-4 py-3 font-medium text-ink-primary">{String(r.memberName)}</td>
                <td className="px-4 py-3 text-ink-secondary">
                  {String(r.bookTitle || r.reason)} ({String(r.reason)})
                </td>
                <td className="px-4 py-3 capitalize text-ink-secondary">{String(r.status)}</td>
                <td className="px-4 py-3 text-right font-mono">
                  ${Number(r.amount).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InventoryView({
  report,
}: {
  report: {
    totalTitles: number;
    archivedTitles: number;
    totalCopies: number;
    byStatus: Array<{ status: string; count: number }>;
  };
}) {
  if (!report) return null;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-border-subtle bg-bg-surface p-4">
          <p className="text-xs text-ink-muted">Active Catalog Titles</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink-primary">
            {report.totalTitles}
          </p>
        </div>
        <div className="rounded-md border border-border-subtle bg-bg-surface p-4">
          <p className="text-xs text-ink-muted">Total Physical Copies</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink-primary">
            {report.totalCopies}
          </p>
        </div>
        <div className="rounded-md border border-border-subtle bg-bg-surface p-4">
          <p className="text-xs text-ink-muted">Archived Titles</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink-secondary">
            {report.archivedTitles}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <th className="px-4 py-3">Physical Copy Status</th>
              <th className="px-4 py-3 text-right">Count</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {report.byStatus.map((row) => (
              <tr key={row.status}>
                <td className="px-4 py-3 capitalize text-ink-primary">
                  {row.status.replace('_', ' ')}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-ink-primary">
                  {row.count}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
