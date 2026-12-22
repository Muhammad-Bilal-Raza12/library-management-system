'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DownloadSimple } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest } from '@/lib/api';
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
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h1 className="heading-3 text-txt-primary">Library Reports &amp; Exports</h1>
          <p className="mt-1 body-6 text-txt-secondary">
            Live database reports with direct CSV export for branch reviews.
          </p>
        </div>

        <a
          href={`${API_BASE}/reports/${tab}?format=csv`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-line-secondary bg-action-tertiary px-3 py-2 button-sm text-txt-primary transition-[background-color,transform] duration-300 ease-curve hover:bg-action-tertiary-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
        >
          <DownloadSimple className="h-4 w-4" weight="regular" aria-hidden="true" />
          Export CSV
        </a>
      </div>

      <div className="divider-h" />

      <div role="tablist" aria-label="Report types" className="mt-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[44px] rounded-lg border px-3 py-2 button-sm transition-[background-color,border-color,color,transform] duration-300 ease-curve active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus ${
              tab === t.id
                ? 'border-line-action-primary bg-action-primary text-txt-on-primary'
                : 'border-line-primary bg-surface-primary text-txt-secondary hover:border-line-secondary hover:bg-surface-secondary hover:text-txt-primary'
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
    </div>
  );
}

function MostBorrowedTable({ rows }: { rows: Array<Record<string, unknown>> }) {
  if (rows.length === 0) {
    return (
      <div className="surface-card p-6 body-6 text-txt-tertiary">No borrowing records yet.</div>
    );
  }
  return (
    <div className="surface-card overflow-x-auto">
      <table className="data-table w-full border-collapse text-left body-6">
        <thead>
          <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
            <th className="px-4 py-3">Title</th>
            <th className="px-4 py-3">Authors</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">ISBN</th>
            <th className="px-4 py-3 text-right">Total loans</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={String(r.bookId)}
              className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
            >
              <td className="px-4 py-3 body-5 text-txt-primary">{String(r.title)}</td>
              <td className="px-4 py-3 text-txt-secondary">{String(r.authors)}</td>
              <td className="px-4 py-3 text-txt-secondary">{String(r.category)}</td>
              <td className="px-4 py-3 data-mono caption-5 text-txt-tertiary">{String(r.isbn)}</td>
              <td className="px-4 py-3 text-right data-mono body-4 text-txt-primary">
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
  if (rows.length === 0) {
    return (
      <div className="surface-card p-6 body-6 text-txt-secondary">No overdue loans right now.</div>
    );
  }
  return (
    <div className="surface-card overflow-x-auto">
      <table className="data-table w-full border-collapse text-left body-6">
        <thead>
          <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
            <th className="px-4 py-3">Member</th>
            <th className="px-4 py-3">Title and barcode</th>
            <th className="px-4 py-3">Due date</th>
            <th className="px-4 py-3 text-right">Days late</th>
            <th className="px-4 py-3 text-right">Unpaid fine</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={String(r.loanId)}
              className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
            >
              <td className="px-4 py-3">
                <p className="body-5 text-txt-primary">{String(r.memberName)}</p>
                <p className="data-mono caption-5 text-txt-tertiary">{String(r.memberNo)}</p>
              </td>
              <td className="px-4 py-3">
                <p className="text-txt-primary">{String(r.bookTitle)}</p>
                <p className="data-mono caption-5 text-txt-tertiary">{String(r.barcode)}</p>
              </td>
              <td className="px-4 py-3 text-txt-secondary">
                {new Date(String(r.dueAt)).toLocaleDateString('en-GB')}
              </td>
              <td className="px-4 py-3 text-right data-mono body-4 text-txt-error">
                {String(r.overdueDays)}
              </td>
              <td className="px-4 py-3 text-right data-mono text-txt-primary">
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
    <div className="surface-card overflow-x-auto">
      <table className="data-table w-full border-collapse text-left body-6">
        <thead>
          <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
            <th className="px-4 py-3">Member no</th>
            <th className="px-4 py-3">Name</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Active loans</th>
            <th className="px-4 py-3 text-right">Total loans</th>
            <th className="px-4 py-3 text-right">Unpaid fines</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={String(r.userId)}
              className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
            >
              <td className="px-4 py-3 data-mono caption-5 text-txt-primary">
                {String(r.memberNo)}
              </td>
              <td className="px-4 py-3">
                <p className="body-5 text-txt-primary">{String(r.name)}</p>
                <p className="caption-5 text-txt-tertiary">{String(r.email)}</p>
              </td>
              <td className="px-4 py-3">
                <StatusChip
                  tone={r.status === 'active' ? 'available' : 'overdue'}
                  label={String(r.status)}
                />
              </td>
              <td className="px-4 py-3 text-right data-mono">{String(r.activeLoans)}</td>
              <td className="px-4 py-3 text-right data-mono">{String(r.totalLoans)}</td>
              <td className="px-4 py-3 text-right data-mono">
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
        <div className="surface-card p-4">
          <p className="caption-4 text-txt-tertiary">Collected (paid)</p>
          <p className="mt-2 data-mono heading-6 text-txt-success">
            ${report.totals.paid.toFixed(2)}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="caption-4 text-txt-tertiary">Outstanding (unpaid)</p>
          <p className="mt-2 data-mono heading-6 text-txt-error">
            ${report.totals.unpaid.toFixed(2)}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="caption-4 text-txt-tertiary">Waived</p>
          <p className="mt-2 data-mono heading-6 text-txt-primary">
            ${report.totals.waived.toFixed(2)}
          </p>
        </div>
      </div>

      <div className="surface-card overflow-x-auto">
        <table className="data-table w-full border-collapse text-left body-6">
          <thead>
            <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Book or reason</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r) => (
              <tr
                key={String(r.fineId)}
                className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
              >
                <td className="px-4 py-3 body-5 text-txt-primary">{String(r.memberName)}</td>
                <td className="px-4 py-3 text-txt-secondary">
                  {String(r.bookTitle || r.reason)} ({String(r.reason)})
                </td>
                <td className="px-4 py-3 capitalize text-txt-secondary">{String(r.status)}</td>
                <td className="px-4 py-3 text-right data-mono">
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
        <div className="surface-card p-4">
          <p className="caption-4 text-txt-tertiary">Active catalog titles</p>
          <p className="mt-2 data-mono heading-6 text-txt-primary">{report.totalTitles}</p>
        </div>
        <div className="surface-card p-4">
          <p className="caption-4 text-txt-tertiary">Total physical copies</p>
          <p className="mt-2 data-mono heading-6 text-txt-primary">{report.totalCopies}</p>
        </div>
        <div className="surface-card p-4">
          <p className="caption-4 text-txt-tertiary">Archived titles</p>
          <p className="mt-2 data-mono heading-6 text-txt-secondary">{report.archivedTitles}</p>
        </div>
      </div>

      <div className="surface-card overflow-x-auto">
        <table className="data-table w-full border-collapse text-left body-6">
          <thead>
            <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
              <th className="px-4 py-3">Physical copy status</th>
              <th className="px-4 py-3 text-right">Count</th>
            </tr>
          </thead>
          <tbody>
            {report.byStatus.map((row) => (
              <tr
                key={row.status}
                className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
              >
                <td className="px-4 py-3 capitalize text-txt-primary">
                  {row.status.replace('_', ' ')}
                </td>
                <td className="px-4 py-3 text-right data-mono body-4 text-txt-primary">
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
