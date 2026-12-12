import { CopyStatus, UserStatus } from '@prisma/client';

/**
 * Format a Date as YYYY-MM-DD in UTC for holiday comparison.
 */
export function toIsoDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Calculate due date by adding loanDays from startDate.
 * If the resulting date lands on a configured holiday (YYYY-MM-DD),
 * advance day-by-day until a non-holiday date is reached.
 */
export function calculateDueDate(startDate: Date, loanDays: number, holidays: string[] = []): Date {
  const holidaySet = new Set(holidays);
  const due = new Date(startDate.getTime());
  due.setUTCDate(due.getUTCDate() + loanDays);

  let guard = 0;
  while (holidaySet.has(toIsoDateKey(due)) && guard < 365) {
    due.setUTCDate(due.getUTCDate() + 1);
    guard += 1;
  }
  return due;
}

/**
 * Calculate whole overdue days between dueAt and returnedAt (0 if on time or early).
 */
export function calculateOverdueDays(dueAt: Date, returnedAt: Date): number {
  const diffMs = returnedAt.getTime() - dueAt.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

/**
 * Calculate overdue fine = overdueDays * finePerDay, optionally capped at replacementPrice.
 */
export function calculateOverdueFine(
  overdueDays: number,
  finePerDay: number,
  replacementPriceCap?: number | null,
): number {
  if (overdueDays <= 0 || finePerDay <= 0) return 0;
  const raw = Number((overdueDays * finePerDay).toFixed(2));
  if (replacementPriceCap !== undefined && replacementPriceCap !== null && replacementPriceCap > 0) {
    return Math.min(raw, Number(replacementPriceCap.toFixed(2)));
  }
  return raw;
}

export interface IssueEligibilityContext {
  memberStatus: UserStatus;
  membershipExpiry: Date | null;
  now: Date;
  activeLoanCount: number;
  maxLoans: number;
  unpaidFinesTotal: number;
  maxUnpaidFines: number;
  copyStatus: CopyStatus;
  isReservedForThisMember: boolean;
}

export interface EligibilityResult {
  allowed: boolean;
  reason: string | null;
  code: string | null;
}

export function evaluateIssueEligibility(ctx: IssueEligibilityContext): EligibilityResult {
  if (ctx.memberStatus !== UserStatus.active) {
    return {
      allowed: false,
      code: 'MEMBER_SUSPENDED',
      reason: 'Cannot issue copy: this member account is currently suspended.',
    };
  }

  if (!ctx.membershipExpiry || ctx.membershipExpiry.getTime() < ctx.now.getTime()) {
    return {
      allowed: false,
      code: 'MEMBERSHIP_EXPIRED',
      reason: 'Cannot issue copy: this member\'s library card has expired. Renew membership first.',
    };
  }

  if (ctx.activeLoanCount >= ctx.maxLoans) {
    return {
      allowed: false,
      code: 'LOAN_LIMIT_REACHED',
      reason: `Cannot issue copy: member already has ${ctx.activeLoanCount} active loans (limit is ${ctx.maxLoans}).`,
    };
  }

  if (ctx.unpaidFinesTotal > ctx.maxUnpaidFines) {
    return {
      allowed: false,
      code: 'UNPAID_FINES_EXCEEDED',
      reason: `Cannot issue copy: unpaid fines of $${ctx.unpaidFinesTotal.toFixed(2)} exceed the allowed limit of $${ctx.maxUnpaidFines.toFixed(2)}.`,
    };
  }

  if (ctx.copyStatus === CopyStatus.available) {
    return { allowed: true, reason: null, code: null };
  }

  if (ctx.copyStatus === CopyStatus.reserved && ctx.isReservedForThisMember) {
    return { allowed: true, reason: null, code: null };
  }

  const statusReasonMap: Record<CopyStatus, string> = {
    available: '',
    on_loan: 'Cannot issue copy: this copy is currently checked out on an open loan.',
    reserved: 'Cannot issue copy: this copy is being held for another member\'s reservation.',
    lost: 'Cannot issue copy: this copy is marked as lost.',
    damaged: 'Cannot issue copy: this copy is marked as damaged and unavailable for circulation.',
    withdrawn: 'Cannot issue copy: this copy has been withdrawn from the collection.',
  };

  return {
    allowed: false,
    code: 'COPY_UNAVAILABLE',
    reason: statusReasonMap[ctx.copyStatus],
  };
}

export interface RenewalEligibilityContext {
  returnedAt: Date | null;
  dueAt: Date;
  now: Date;
  renewCount: number;
  maxRenewals: number;
  waitingReservationsCount: number;
}

export function evaluateRenewalEligibility(ctx: RenewalEligibilityContext): EligibilityResult {
  if (ctx.returnedAt !== null) {
    return {
      allowed: false,
      code: 'LOAN_ALREADY_RETURNED',
      reason: 'Cannot renew: this loan has already been returned.',
    };
  }

  if (ctx.dueAt.getTime() < ctx.now.getTime()) {
    return {
      allowed: false,
      code: 'LOAN_OVERDUE',
      reason: 'Cannot renew: this loan is already overdue. Please return the copy to the desk.',
    };
  }

  if (ctx.renewCount >= ctx.maxRenewals) {
    return {
      allowed: false,
      code: 'RENEWAL_LIMIT_REACHED',
      reason: `Cannot renew: maximum renewal limit (${ctx.maxRenewals}) has been reached.`,
    };
  }

  if (ctx.waitingReservationsCount > 0) {
    return {
      allowed: false,
      code: 'TITLE_RESERVED',
      reason: `Cannot renew: ${ctx.waitingReservationsCount} ${ctx.waitingReservationsCount === 1 ? 'member is' : 'members are'} waiting in the reservation queue for this title.`,
    };
  }

  return { allowed: true, reason: null, code: null };
}

export interface QueueReservationItem {
  id: string;
  userId: string;
  createdAt: Date;
}

/**
 * Sort waiting reservations in strict first-come, first-served order (oldest createdAt first).
 */
export function orderReservationQueue<T extends QueueReservationItem>(items: T[]): T[] {
  return [...items].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}
