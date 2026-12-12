import cron, { ScheduledTask } from 'node-cron';
import { FineReason, FineStatus, NotificationType, UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { getLibrarySettings } from '../services/settings.service';
import { calculateOverdueDays, calculateOverdueFine } from '../services/rules';
import { createNotification } from '../services/notifications.service';
import { expireReadyHolds } from '../services/reservations.service';

export async function runDueSoonReminders(now = new Date()): Promise<number> {
  const settings = await getLibrarySettings();
  const windowEnd = new Date(now.getTime() + settings.dueSoonDays * 24 * 60 * 60 * 1000);

  const dueSoonLoans = await prisma.loan.findMany({
    where: {
      returnedAt: null,
      dueAt: { gte: now, lte: windowEnd },
    },
    include: {
      copy: { include: { book: { select: { title: true } } } },
      user: { select: { id: true, email: true } },
    },
  });

  let sent = 0;
  for (const loan of dueSoonLoans) {
    const remainingRenewals = Math.max(0, settings.maxRenewals - loan.renewCount);
    const dueStr = loan.dueAt.toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    const message = `"${loan.copy.book.title}" is due ${dueStr}. ${remainingRenewals} ${remainingRenewals === 1 ? 'renewal' : 'renewals'} left.`;

    await createNotification({
      userId: loan.userId,
      emailTo: loan.user.email,
      type: NotificationType.due_soon,
      message,
    });
    sent += 1;
  }

  return sent;
}

export async function runOverdueScan(now = new Date()): Promise<{
  overdueLoans: number;
  finesUpdated: number;
}> {
  const settings = await getLibrarySettings();
  const overdueLoans = await prisma.loan.findMany({
    where: {
      returnedAt: null,
      dueAt: { lt: now },
    },
    include: {
      copy: { include: { book: { select: { title: true, replacementPrice: true } } } },
      user: { select: { id: true, email: true } },
    },
  });

  let finesUpdated = 0;
  for (const loan of overdueLoans) {
    const overdueDays = calculateOverdueDays(loan.dueAt, now);
    const fineAmount = calculateOverdueFine(
      overdueDays,
      settings.finePerDay,
      loan.copy.book.replacementPrice ? Number(loan.copy.book.replacementPrice) : null,
    );

    if (fineAmount > 0) {
      const existingFine = await prisma.fine.findFirst({
        where: { loanId: loan.id, reason: FineReason.overdue, status: FineStatus.unpaid },
      });

      if (existingFine) {
        await prisma.fine.update({
          where: { id: existingFine.id },
          data: { amount: fineAmount },
        });
      } else {
        await prisma.fine.create({
          data: {
            loanId: loan.id,
            userId: loan.userId,
            amount: fineAmount,
            reason: FineReason.overdue,
            status: FineStatus.unpaid,
          },
        });
      }
      finesUpdated += 1;
    }

    await createNotification({
      userId: loan.userId,
      emailTo: loan.user.email,
      type: NotificationType.overdue,
      message: `"${loan.copy.book.title}" is ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'} overdue. Current overdue fine: $${fineAmount.toFixed(2)}.`,
    });
  }

  return { overdueLoans: overdueLoans.length, finesUpdated };
}

export async function runHoldExpiryScan(now = new Date()): Promise<number> {
  return expireReadyHolds(now);
}

export async function runMembershipExpiryScan(now = new Date()): Promise<number> {
  const expiredProfiles = await prisma.memberProfile.findMany({
    where: {
      membershipExpiry: { lt: now },
      user: { role: UserRole.member, status: UserStatus.active },
    },
    include: {
      user: { select: { id: true, email: true, name: true } },
    },
  });

  let notified = 0;
  for (const profile of expiredProfiles) {
    await createNotification({
      userId: profile.userId,
      emailTo: profile.user.email,
      type: NotificationType.membership_expiring,
      message: `Your library membership (${profile.memberNo}) has expired. Please visit the circulation desk to renew borrowing privileges.`,
    });
    notified += 1;
  }

  return notified;
}

const activeTasks: ScheduledTask[] = [];

export function startScheduledJobs(): void {
  if (activeTasks.length > 0) return;

  // Daily 08:00 — Due soon reminders
  activeTasks.push(
    cron.schedule('0 8 * * *', () => {
      runDueSoonReminders().catch((err) => console.error('[Cron dueSoon]', err));
    }),
  );

  // Daily 01:00 — Overdue scan & running fines
  activeTasks.push(
    cron.schedule('0 1 * * *', () => {
      runOverdueScan().catch((err) => console.error('[Cron overdueScan]', err));
    }),
  );

  // Hourly — Expire ready reservation holds and auto-pass to next member
  activeTasks.push(
    cron.schedule('0 * * * *', () => {
      runHoldExpiryScan().catch((err) => console.error('[Cron holdExpiry]', err));
    }),
  );

  // Daily 06:00 — Membership expiry check
  activeTasks.push(
    cron.schedule('0 6 * * *', () => {
      runMembershipExpiryScan().catch((err) => console.error('[Cron membershipExpiry]', err));
    }),
  );
}

export function stopScheduledJobs(): void {
  while (activeTasks.length > 0) {
    activeTasks.pop()?.stop();
  }
}
