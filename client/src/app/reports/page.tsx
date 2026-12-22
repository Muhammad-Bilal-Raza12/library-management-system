'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DownloadSimple } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest } from '@/lib/api';
import { StaffShell } from '@/components/layout/StaffShell';
import { Alert } from '@/components/ui/Alert';
import { StatusChip } from '@/components/ui/StatusChip';
import { PageHeaderSkeleton, TableSkeleton } from '@/components/ui/Skeleton';

type ReportTab = 'most-borrowed' | 'overdue' | 'active-members' | 'fines-collected' | 'inventory';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

const TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'most-borrowed', label: 'Most borrowed' },
  { id: 'overdue', label: 'Overdue list' },
  { id: 'active-members', label: 'Active members' },
  { id: 'fines-collected', label: 'Fines collected' },
  { id: 'inventory', label: 'Inventory status' },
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
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <Alert tone="error" title="Staff access required">
          Library reports are restricted to librarians and administrators.
        </Alert>
      </div>
    );
  }

  return (
    <StaffShell>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Reports</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Live database reports with CSV export.
          </p>
        </div>

        <a
          href={`${API_BASE}/reports/${tab}?format=csv`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-ink transition-colors duration-150 hover:bg-primary-hover"
        >
          <DownloadSimple className="h-4 w-4" weight="bold" aria-hidden="true" />
          Export CSV
        </a>
      </div>

      <div
        role="tablist"
        aria-label="Report types"
        className="no-scrollbar mt-4 flex gap-2 overflow-x-auto border-b border-line"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[44px] shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors ${
              tab === t.id
                ? 'border-primary text-ink dark:border-accent'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {isLoading ? (
          <TableSkeleton rows={5} columns={5} />
        ) : isError ? (
          <Alert tone="error">Could not generate this report. Retry shortly.</Alert>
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
    </StaffShell>
  );
}

function MostBorrowedTable({ rows }: { rows: Array<Record<string, unknown>> }) {
  if (rows.length === 0) return <p className="text-sm text-ink-muted">No borrowing records yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="data-table w-full border-collapse text-left text-sm">
        <thead>
          <tr className="font-semibold text-ink-muted">
            <th className="py-3 pr-4">Title</th>
            <th className="py-3 pr-4">Authors</th>
            <th className="py-3 pr-4">Category</th>
            <th className="py-3 pr-4">ISBN</th>
            <th className="py-3 text-right">Total loans</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.bookId)} className="hover:bg-surface">
              <td className="py-3 pr-4 font-semibold text-ink">{String(r.title)}</td>
              <td className="py-3 pr-4 text-ink-muted">{String(r.authors)}</td>
              <td className="py-3 pr-4 text-ink-muted">{String(r.category)}</td>
              <td className="py-3 pr-4 text-ink-muted num-tabular">{String(r.isbn)}</td>
              <td className="py-3 text-right font-bold text-ink num-tabular">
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
  if (rows.length === 0) return <p className="text-sm text-ink-muted">No overdue loans right now.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="data-table w-full border-collapse text-left text-sm">
        <thead>
          <tr className="font-semibold text-ink-muted">
            <th className="py-3 pr-4">Member</th>
            <th className="py-3 pr-4">Title and barcode</th>
            <th className="py-3 pr-4">Due date</th>
            <th className="py-3 pr-4 text-right">Days late</th>
            <th className="py-3 text-right">Unpaid fine</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.loanId)} className="hover:bg-surface">
              <td className="py-3 pr-4">
                <p className="font-semibold text-ink">{String(r.memberName)}</p>
                <p className="text-xs text-ink-muted num-tabular">{String(r.memberNo)}</p>
              </td>
              <td className="py-3 pr-4">
                <p className="text-ink">{String(r.bookTitle)}</p>
                <p className="text-xs text-ink-muted num-tabular">{String(r.barcode)}</p>
              </td>
              <td className="py-3 pr-4 text-ink-muted">
                {new Date(String(r.dueAt)).toLocaleDateString('en-GB')}
              </td>
              <td className="py-3 pr-4 text-right font-bold text-danger num-tabular">
                {String(r.overdueDays)}
              </td>
              <td className="py-3 text-right font-semibold text-ink num-tabular">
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
    <div className="overflow-x-auto">
      <table className="data-table w-full border-collapse text-left text-sm">
        <thead>
          <tr className="font-semibold text-ink-muted">
            <th className="py-3 pr-4">Member no</th>
            <th className="py-3 pr-4">Name</th>
            <th className="py-3 pr-4">Status</th>
            <th className="py-3 pr-4 text-right">Active loans</th>
            <th className="py-3 pr-4 text-right">Total loans</th>
            <th className="py-3 text-right">Unpaid fines</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.userId)} className="hover:bg-surface">
              <td className="py-3 pr-4 text-ink num-tabular">{String(r.memberNo)}</td>
              <td className="py-3 pr-4">
                <p className="font-semibold text-ink">{String(r.name)}</p>
                <p className="text-xs text-ink-muted">{String(r.email)}</p>
              </td>
              <td className="py-3 pr-4">
                <StatusChip
                  tone={r.status === 'active' ? 'available' : 'overdue'}
                  label={String(r.status)}
                />
              </td>
              <td className="py-3 pr-4 text-right num-tabular">{String(r.activeLoans)}</td>
              <td className="py-3 pr-4 text-right num-tabular">{String(r.totalLoans)}</td>
              <td className="py-3 text-right font-semibold num-tabular">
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
    <div className="space-y-6">
      <div className="flex flex-wrap gap-x-10 gap-y-4 border-b border-line pb-5">
        <div>
          <p className="text-sm text-ink-muted">Collected (paid)</p>
          <p className="font-display text-2xl font-bold text-ok num-tabular">
            ${report.totals.paid.toFixed(2)}
          </p>
        </div>
        <div>
          <p className="text-sm text-ink-muted">Outstanding (unpaid)</p>
          <p className="font-display text-2xl font-bold text-danger num-tabular">
            ${report.totals.unpaid.toFixed(2)}
          </p>
        </div>
        <div>
          <p className="text-sm text-ink-muted">Waived</p>
          <p className="font-display text-2xl font-bold text-ink num-tabular">
            ${report.totals.waived.toFixed(2)}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="data-table w-full border-collapse text-left text-sm">
          <thead>
            <tr className="font-semibold text-ink-muted">
              <th className="py-3 pr-4">Member</th>
              <th className="py-3 pr-4">Book or reason</th>
              <th className="py-3 pr-4">Status</th>
              <th className="py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => (
              <tr key={String(r.fineId)} className="hover:bg-surface">
                <td className="py-3 pr-4 font-semibold text-ink">{String(r.memberName)}</td>
                <td className="py-3 pr-4 text-ink-muted">
                  {String(r.bookTitle || r.reason)} ({String(r.reason)})
                </td>
                <td className="py-3 pr-4 capitalize text-ink-muted">{String(r.status)}</td>
                <td className="py-3 text-right font-semibold num-tabular">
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
    <div className="space-y-6">
      <div className="flex flex-wrap gap-x-10 gap-y-4 border-b border-line pb-5">
        <div>
          <p className="text-sm text-ink-muted">Active catalog titles</p>
          <p className="font-display text-2xl font-bold text-ink num-tabular">
            {report.totalTitles}
          </p>
        </div>
        <div>
          <p className="text-sm text-ink-muted">Total physical copies</p>
          <p className="font-display text-2xl font-bold text-ink num-tabular">
            {report.totalCopies}
          </p>
        </div>
        <div>
          <p className="text-sm text-ink-muted">Archived titles</p>
          <p className="font-display text-2xl font-bold text-ink-muted num-tabular">
            {report.archivedTitles}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="data-table w-full border-collapse text-left text-sm">
          <thead>
            <tr className="font-semibold text-ink-muted">
              <th className="py-3 pr-4">Physical copy status</th>
              <th className="py-3 text-right">Count</th>
            </tr>
          </thead>
          <tbody>
            {report.byStatus.map((row) => (
              <tr key={row.status} className="hover:bg-surface">
                <td className="py-3 pr-4 capitalize text-ink">
                  {row.status.replace('_', ' ')}
                </td>
                <td className="py-3 text-right font-bold text-ink num-tabular">{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
