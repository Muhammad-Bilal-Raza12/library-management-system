'use client';

import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StaffShell } from '@/components/layout/StaffShell';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { StatusChip } from '@/components/ui/StatusChip';
import { PageHeaderSkeleton } from '@/components/ui/Skeleton';

type AdminTab = 'settings' | 'categories' | 'staff' | 'audit';

interface LibrarySettings {
  loanDays: number;
  maxLoans: number;
  maxRenewals: number;
  finePerDay: number;
  holdDays: number;
  maxUnpaidFines: number;
  dueSoonDays: number;
  holidays: string[];
}

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: 'librarian' | 'admin';
  status: 'active' | 'suspended';
  createdAt: string;
}

interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  details: Record<string, unknown> | null;
  at: string;
  actor: { name: string; email: string; role: string };
}

export default function AdminPage() {
  const { user, isLoading: authLoading } = useAuth();
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<AdminTab>('settings');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  const [loanDays, setLoanDays] = useState('14');
  const [maxLoans, setMaxLoans] = useState('5');
  const [maxRenewals, setMaxRenewals] = useState('2');
  const [finePerDay, setFinePerDay] = useState('1.00');
  const [holdDays, setHoldDays] = useState('3');
  const [maxUnpaidFines, setMaxUnpaidFines] = useState('10.00');
  const [holidaysStr, setHolidaysStr] = useState('');

  const [newCatName, setNewCatName] = useState('');

  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'librarian' | 'admin'>('librarian');

  const { data: settings } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () => (await apiRequest<LibrarySettings>('/settings')).data,
    enabled: isAdmin,
  });

  useEffect(() => {
    if (settings) {
      setLoanDays(String(settings.loanDays));
      setMaxLoans(String(settings.maxLoans));
      setMaxRenewals(String(settings.maxRenewals));
      setFinePerDay(settings.finePerDay.toFixed(2));
      setHoldDays(String(settings.holdDays));
      setMaxUnpaidFines(settings.maxUnpaidFines.toFixed(2));
      setHolidaysStr(settings.holidays.join(', '));
    }
  }, [settings]);

  const { data: categories = [] } = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: async () =>
      (await apiRequest<Array<{ id: string; name: string; bookCount: number }>>('/categories'))
        .data,
    enabled: isAdmin && tab === 'categories',
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['admin', 'staff'],
    queryFn: async () => (await apiRequest<StaffUser[]>('/staff')).data,
    enabled: isAdmin && tab === 'staff',
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['admin', 'audit-logs'],
    queryFn: async () => (await apiRequest<AuditEntry[]>('/audit-logs?limit=50')).data,
    enabled: isAdmin && tab === 'audit',
  });

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const holidays = holidaysStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest('/settings', {
        method: 'PUT',
        body: JSON.stringify({
          loan_days: Number(loanDays),
          max_loans: Number(maxLoans),
          max_renewals: Number(maxRenewals),
          fine_per_day: Number(finePerDay),
          hold_days: Number(holdDays),
          max_unpaid_fines: Number(maxUnpaidFines),
          holidays,
        }),
      });
      setFeedback({ tone: 'success', text: 'Library policy settings updated and logged.' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await apiRequest('/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName }),
      });
      setNewCatName('');
      setFeedback({ tone: 'success', text: 'Category added.' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not add category.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await apiRequest('/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName,
          email: staffEmail,
          password: staffPassword,
          role: staffRole,
        }),
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setFeedback({ tone: 'success', text: 'Staff account created.' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not create staff account.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <Alert tone="error" title="Administrator access required">
          System settings, staff management, and audit logs are restricted to administrators.
        </Alert>
      </div>
    );
  }

  return (
    <StaffShell>
      <div className="border-b border-line pb-5">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
          Administration
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Loan policies, holiday dates, categories, staff accounts, and audit history.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Administration sections"
        className="no-scrollbar mt-4 flex gap-2 overflow-x-auto border-b border-line"
      >
        {(
          [
            ['settings', 'Loan rules & holidays'],
            ['categories', 'Categories'],
            ['staff', 'Staff accounts'],
            ['audit', 'Audit log'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id);
              setFeedback(null);
            }}
            className={`min-h-[44px] shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors ${
              tab === id
                ? 'border-primary text-ink dark:border-accent'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-6">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {tab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Loan period (days)"
              type="number"
              min={1}
              value={loanDays}
              onChange={(e) => setLoanDays(e.target.value)}
            />
            <Input
              label="Max active loans per member"
              type="number"
              min={1}
              value={maxLoans}
              onChange={(e) => setMaxLoans(e.target.value)}
            />
            <Input
              label="Max renewals per loan"
              type="number"
              min={0}
              value={maxRenewals}
              onChange={(e) => setMaxRenewals(e.target.value)}
            />
            <Input
              label="Overdue fine per day ($)"
              type="number"
              step="0.25"
              min={0}
              value={finePerDay}
              onChange={(e) => setFinePerDay(e.target.value)}
            />
            <Input
              label="Reservation hold window (days)"
              type="number"
              min={1}
              value={holdDays}
              onChange={(e) => setHoldDays(e.target.value)}
            />
            <Input
              label="Unpaid fine blocking threshold ($)"
              type="number"
              step="0.50"
              min={0}
              value={maxUnpaidFines}
              onChange={(e) => setMaxUnpaidFines(e.target.value)}
            />
            <div className="sm:col-span-2">
              <Input
                label="Library holidays (separated by commas, YYYY-MM-DD)"
                value={holidaysStr}
                onChange={(e) => setHolidaysStr(e.target.value)}
                placeholder="2026-12-25, 2027-01-01"
                hint="Due dates landing on a holiday advance to the next open day."
              />
            </div>
            <div className="pt-2 sm:col-span-2">
              <Button type="submit" isLoading={saving}>
                Save policy settings
              </Button>
            </div>
          </form>
        )}

        {tab === 'categories' && (
          <div className="space-y-6">
            <form onSubmit={handleCreateCategory} className="flex max-w-lg flex-wrap items-end gap-3">
              <div className="min-w-[200px] flex-1">
                <Input
                  label="New category name"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
              </div>
              <Button type="submit" isLoading={saving}>
                Add category
              </Button>
            </form>

            <div className="overflow-x-auto">
              <table className="data-table w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="font-semibold text-ink-muted">
                    <th className="py-3 pr-4">Category</th>
                    <th className="py-3 text-right">Titles</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.id} className="hover:bg-surface">
                      <td className="py-3 pr-4 font-semibold text-ink">{c.name}</td>
                      <td className="py-3 text-right num-tabular">{c.bookCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'staff' && (
          <div className="space-y-8">
            <form
              onSubmit={handleCreateStaff}
              className="grid max-w-2xl grid-cols-1 gap-4 rounded-md border border-line bg-surface p-6 sm:grid-cols-2"
            >
              <h2 className="font-display text-xl font-bold text-ink sm:col-span-2">
                Add staff account
              </h2>
              <Input
                label="Full name"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
              />
              <Input
                label="Email"
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
              />
              <Input
                label="Temporary password"
                type="password"
                required
                minLength={8}
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
              />
              <div>
                <label htmlFor="staff-role" className="block text-sm font-semibold text-ink">
                  Role
                </label>
                <select
                  id="staff-role"
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value as 'librarian' | 'admin')}
                  className="mt-1.5 min-h-[44px] w-full rounded-md border border-line-strong bg-bg px-3 text-sm text-ink"
                >
                  <option value="librarian">Librarian</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" isLoading={saving}>
                  Create staff account
                </Button>
              </div>
            </form>

            <div className="overflow-x-auto">
              <table className="data-table w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="font-semibold text-ink-muted">
                    <th className="py-3 pr-4">Name</th>
                    <th className="py-3 pr-4">Email</th>
                    <th className="py-3 pr-4">Role</th>
                    <th className="py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s) => (
                    <tr key={s.id} className="hover:bg-surface">
                      <td className="py-3 pr-4 font-semibold text-ink">{s.name}</td>
                      <td className="py-3 pr-4 text-ink-muted">{s.email}</td>
                      <td className="py-3 pr-4 capitalize text-ink">{s.role}</td>
                      <td className="py-3">
                        <StatusChip
                          tone={s.status === 'active' ? 'available' : 'overdue'}
                          label={s.status}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'audit' && (
          <div className="overflow-x-auto">
            <table className="data-table w-full border-collapse text-left text-sm">
              <thead>
                <tr className="font-semibold text-ink-muted">
                  <th className="py-3 pr-4">Timestamp</th>
                  <th className="py-3 pr-4">Staff member</th>
                  <th className="py-3 pr-4">Action</th>
                  <th className="py-3 pr-4">Entity</th>
                  <th className="py-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface">
                    <td className="whitespace-nowrap py-3 pr-4 text-xs text-ink-muted num-tabular">
                      {new Date(log.at).toLocaleString('en-GB')}
                    </td>
                    <td className="py-3 pr-4 text-ink">{log.actor.name}</td>
                    <td className="py-3 pr-4 text-xs font-semibold text-primary dark:text-accent">
                      {log.action}
                    </td>
                    <td className="py-3 pr-4 text-ink-muted">{log.entity}</td>
                    <td className="max-w-md truncate py-3 text-xs text-ink-muted">
                      {log.details ? JSON.stringify(log.details) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </StaffShell>
  );
}
