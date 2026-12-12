import { prisma } from '../config/prisma';
import { recordAuditLog } from './audit.service';

export interface LibrarySettings {
  loanDays: number;
  maxLoans: number;
  maxRenewals: number;
  finePerDay: number;
  holdDays: number;
  maxUnpaidFines: number;
  dueSoonDays: number;
  holidays: string[];
}

export const DEFAULT_SETTINGS: LibrarySettings = {
  loanDays: 14,
  maxLoans: 5,
  maxRenewals: 2,
  finePerDay: 1.0,
  holdDays: 3,
  maxUnpaidFines: 10.0,
  dueSoonDays: 2,
  holidays: [],
};

function parsePositiveInt(val: string | undefined, fallback: number): number {
  if (val === undefined) return fallback;
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function parsePositiveFloat(val: string | undefined, fallback: number): number {
  if (val === undefined) return fallback;
  const n = Number.parseFloat(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function parseHolidays(val: string | undefined): string[] {
  if (!val) return [];
  try {
    const parsed = JSON.parse(val);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

export async function getLibrarySettings(): Promise<LibrarySettings> {
  const rows = await prisma.setting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value]));

  return {
    loanDays: parsePositiveInt(map.get('loan_days'), DEFAULT_SETTINGS.loanDays),
    maxLoans: parsePositiveInt(map.get('max_loans'), DEFAULT_SETTINGS.maxLoans),
    maxRenewals: parsePositiveInt(map.get('max_renewals'), DEFAULT_SETTINGS.maxRenewals),
    finePerDay: parsePositiveFloat(map.get('fine_per_day'), DEFAULT_SETTINGS.finePerDay),
    holdDays: parsePositiveInt(map.get('hold_days'), DEFAULT_SETTINGS.holdDays),
    maxUnpaidFines: parsePositiveFloat(
      map.get('max_unpaid_fines'),
      DEFAULT_SETTINGS.maxUnpaidFines,
    ),
    dueSoonDays: parsePositiveInt(map.get('due_soon_days'), DEFAULT_SETTINGS.dueSoonDays),
    holidays: parseHolidays(map.get('holidays')),
  };
}

export async function updateLibrarySettings(
  actorId: string,
  updates: Partial<{
    loan_days: number;
    max_loans: number;
    max_renewals: number;
    fine_per_day: number;
    hold_days: number;
    max_unpaid_fines: number;
    due_soon_days: number;
    holidays: string[];
  }>,
): Promise<LibrarySettings> {
  const entries: Array<[string, string]> = [];
  if (updates.loan_days !== undefined) entries.push(['loan_days', String(updates.loan_days)]);
  if (updates.max_loans !== undefined) entries.push(['max_loans', String(updates.max_loans)]);
  if (updates.max_renewals !== undefined)
    entries.push(['max_renewals', String(updates.max_renewals)]);
  if (updates.fine_per_day !== undefined)
    entries.push(['fine_per_day', updates.fine_per_day.toFixed(2)]);
  if (updates.hold_days !== undefined) entries.push(['hold_days', String(updates.hold_days)]);
  if (updates.max_unpaid_fines !== undefined)
    entries.push(['max_unpaid_fines', updates.max_unpaid_fines.toFixed(2)]);
  if (updates.due_soon_days !== undefined)
    entries.push(['due_soon_days', String(updates.due_soon_days)]);
  if (updates.holidays !== undefined)
    entries.push(['holidays', JSON.stringify(updates.holidays)]);

  await prisma.$transaction(async (tx) => {
    for (const [key, value] of entries) {
      await tx.setting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      });
    }
    await recordAuditLog(
      {
        actorId,
        action: 'SETTINGS_UPDATED',
        entity: 'settings',
        entityId: 'system',
        details: updates,
      },
      tx,
    );
  });

  return getLibrarySettings();
}
