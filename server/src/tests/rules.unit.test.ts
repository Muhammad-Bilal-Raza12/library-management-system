import { describe, it, expect } from 'vitest';
import { CopyStatus, UserStatus } from '@prisma/client';
import {
  calculateDueDate,
  calculateOverdueDays,
  calculateOverdueFine,
  evaluateIssueEligibility,
  evaluateRenewalEligibility,
  orderReservationQueue,
} from '../services/rules';

describe('Unit Tests — Library Business Rules', () => {
  describe('Due Date Calculation', () => {
    it('adds loanDays to startDate when no holidays interfere', () => {
      const start = new Date('2026-05-01T10:00:00Z');
      const due = calculateDueDate(start, 14, []);
      expect(due.toISOString().slice(0, 10)).toBe('2026-05-15');
    });

    it('skips configured holidays when due date falls on a holiday', () => {
      const start = new Date('2026-12-11T10:00:00Z');
      const due = calculateDueDate(start, 14, ['2026-12-25', '2026-12-26']);
      expect(due.toISOString().slice(0, 10)).toBe('2026-12-27');
    });
  });

  describe('Overdue Days & Fine Calculation', () => {
    it('returns 0 overdue days and $0 fine when returned on or before due date', () => {
      const due = new Date('2026-05-15T10:00:00Z');
      const returned = new Date('2026-05-15T09:00:00Z');
      const days = calculateOverdueDays(due, returned);
      expect(days).toBe(0);
      expect(calculateOverdueFine(days, 1.5)).toBe(0);
    });

    it('calculates overdue days x finePerDay accurately', () => {
      const due = new Date('2026-05-10T10:00:00Z');
      const returned = new Date('2026-05-15T12:00:00Z'); // 5 days + 2h -> 6 days
      const days = calculateOverdueDays(due, returned);
      expect(days).toBe(6);
      expect(calculateOverdueFine(days, 1.25)).toBe(7.5);
    });

    it('caps overdue fine at book replacement price when configured', () => {
      expect(calculateOverdueFine(60, 1.0, 25.0)).toBe(25.0);
    });
  });

  describe('Issue Eligibility Rules', () => {
    const baseCtx = {
      memberStatus: UserStatus.active,
      membershipExpiry: new Date('2027-01-01T00:00:00Z'),
      now: new Date('2026-06-01T00:00:00Z'),
      activeLoanCount: 2,
      maxLoans: 5,
      unpaidFinesTotal: 2.0,
      maxUnpaidFines: 10.0,
      copyStatus: CopyStatus.available,
      isReservedForThisMember: false,
    };

    it('allows borrowing when all checks pass', () => {
      const res = evaluateIssueEligibility(baseCtx);
      expect(res.allowed).toBe(true);
      expect(res.reason).toBeNull();
    });

    it('blocks suspended members with exact reason', () => {
      const res = evaluateIssueEligibility({ ...baseCtx, memberStatus: UserStatus.suspended });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('MEMBER_SUSPENDED');
      expect(res.reason).toContain('suspended');
    });

    it('blocks expired memberships with exact reason', () => {
      const res = evaluateIssueEligibility({
        ...baseCtx,
        membershipExpiry: new Date('2026-05-01T00:00:00Z'),
      });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('MEMBERSHIP_EXPIRED');
    });

    it('blocks when active loan limit is reached', () => {
      const res = evaluateIssueEligibility({ ...baseCtx, activeLoanCount: 5, maxLoans: 5 });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('LOAN_LIMIT_REACHED');
      expect(res.reason).toContain('5 active loans');
    });

    it('blocks when unpaid fines exceed configured threshold', () => {
      const res = evaluateIssueEligibility({ ...baseCtx, unpaidFinesTotal: 12.5, maxUnpaidFines: 10 });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('UNPAID_FINES_EXCEEDED');
      expect(res.reason).toContain('$12.50');
    });

    it('blocks reserved copy for a different member, allows for the holding member', () => {
      const blocked = evaluateIssueEligibility({
        ...baseCtx,
        copyStatus: CopyStatus.reserved,
        isReservedForThisMember: false,
      });
      expect(blocked.allowed).toBe(false);
      expect(blocked.code).toBe('COPY_UNAVAILABLE');

      const allowed = evaluateIssueEligibility({
        ...baseCtx,
        copyStatus: CopyStatus.reserved,
        isReservedForThisMember: true,
      });
      expect(allowed.allowed).toBe(true);
    });
  });

  describe('Renewal Eligibility Rules', () => {
    const baseRenew = {
      returnedAt: null,
      dueAt: new Date('2026-06-15T00:00:00Z'),
      now: new Date('2026-06-10T00:00:00Z'),
      renewCount: 1,
      maxRenewals: 2,
      waitingReservationsCount: 0,
    };

    it('allows eligible renewal', () => {
      expect(evaluateRenewalEligibility(baseRenew).allowed).toBe(true);
    });

    it('blocks overdue loan renewal', () => {
      const res = evaluateRenewalEligibility({
        ...baseRenew,
        dueAt: new Date('2026-06-08T00:00:00Z'),
      });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('LOAN_OVERDUE');
    });

    it('blocks renewal when renewal limit reached', () => {
      const res = evaluateRenewalEligibility({ ...baseRenew, renewCount: 2, maxRenewals: 2 });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('RENEWAL_LIMIT_REACHED');
    });

    it('blocks renewal when someone is waiting in the reservation queue', () => {
      const res = evaluateRenewalEligibility({ ...baseRenew, waitingReservationsCount: 2 });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe('TITLE_RESERVED');
    });
  });

  describe('Reservation Queue Ordering', () => {
    it('orders reservations strictly first-come, first-served by createdAt', () => {
      const ordered = orderReservationQueue([
        { id: 'r3', userId: 'u3', createdAt: new Date('2026-05-03T10:00:00Z') },
        { id: 'r1', userId: 'u1', createdAt: new Date('2026-05-01T08:00:00Z') },
        { id: 'r2', userId: 'u2', createdAt: new Date('2026-05-01T09:30:00Z') },
      ]);
      expect(ordered.map((r) => r.id)).toEqual(['r1', 'r2', 'r3']);
    });
  });
});
