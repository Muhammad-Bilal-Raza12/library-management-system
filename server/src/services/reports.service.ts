import { CopyStatus, FineStatus, ReservationStatus, UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { calculateOverdueDays } from './rules';
import { getLibrarySettings } from './settings.service';
import { computeEffectiveUnpaidFines } from './circulation.service';

export function rowsToCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const escapeCell = (val: string | number | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escapeCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCell).join(','));
  }
  return lines.join('\n');
}

export async function getDashboardStats(actor: { id: string; role: UserRole }) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (actor.role === UserRole.member) {
    const settings = await getLibrarySettings();
    const [activeLoans, overdueLoans, activeReservations, unpaidFinesTotal, unreadNotifications] =
      await Promise.all([
        prisma.loan.count({ where: { userId: actor.id, returnedAt: null } }),
        prisma.loan.count({
          where: { userId: actor.id, returnedAt: null, dueAt: { lt: now } },
        }),
        prisma.reservation.count({
          where: {
            userId: actor.id,
            status: { in: [ReservationStatus.waiting, ReservationStatus.ready] },
          },
        }),
        computeEffectiveUnpaidFines(prisma, actor.id, settings, now),
        prisma.notification.count({ where: { userId: actor.id, read: false } }),
      ]);

    return {
      role: actor.role,
      activeLoans,
      overdueLoans,
      activeReservations,
      unpaidFinesTotal,
      unreadNotifications,
    };
  }

  const [
    loansToday,
    openLoans,
    overdueLoans,
    reservationsWaiting,
    reservationsReady,
    unpaidFines,
    totalBooks,
    availableCopies,
    activeMembers,
  ] = await Promise.all([
    prisma.loan.count({ where: { issuedAt: { gte: startOfToday } } }),
    prisma.loan.count({ where: { returnedAt: null } }),
    prisma.loan.count({ where: { returnedAt: null, dueAt: { lt: now } } }),
    prisma.reservation.count({ where: { status: ReservationStatus.waiting } }),
    prisma.reservation.count({ where: { status: ReservationStatus.ready } }),
    prisma.fine.aggregate({
      where: { status: FineStatus.unpaid },
      _sum: { amount: true },
    }),
    prisma.book.count({ where: { archived: false } }),
    prisma.copy.count({ where: { status: CopyStatus.available } }),
    prisma.user.count({ where: { role: UserRole.member, status: UserStatus.active } }),
  ]);

  return {
    role: actor.role,
    loansToday,
    openLoans,
    overdueLoans,
    reservationsWaiting,
    reservationsReady,
    unpaidFinesTotal: Number(unpaidFines._sum.amount ?? 0),
    totalBooks,
    availableCopies,
    activeMembers,
  };
}

export async function reportMostBorrowed(limit = 25) {
  const loans = await prisma.loan.findMany({
    include: {
      copy: {
        include: {
          book: {
            select: {
              id: true,
              isbn: true,
              title: true,
              category: { select: { name: true } },
              bookAuthors: { include: { author: { select: { name: true } } } },
            },
          },
        },
      },
    },
  });

  const counts = new Map<
    string,
    {
      bookId: string;
      isbn: string;
      title: string;
      authors: string;
      category: string;
      borrowCount: number;
    }
  >();

  for (const l of loans) {
    const b = l.copy.book;
    const prev = counts.get(b.id);
    if (prev) {
      prev.borrowCount += 1;
    } else {
      counts.set(b.id, {
        bookId: b.id,
        isbn: b.isbn,
        title: b.title,
        authors: b.bookAuthors.map((ba) => ba.author.name).join('; '),
        category: b.category.name,
        borrowCount: 1,
      });
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.borrowCount - a.borrowCount)
    .slice(0, limit);
}

export async function reportOverdueList() {
  const now = new Date();
  const loans = await prisma.loan.findMany({
    where: { returnedAt: null, dueAt: { lt: now } },
    orderBy: { dueAt: 'asc' },
    include: {
      copy: {
        include: { book: { select: { id: true, title: true, isbn: true } } },
      },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          memberProfile: { select: { memberNo: true, phone: true } },
        },
      },
      fines: { where: { status: FineStatus.unpaid }, select: { amount: true } },
    },
  });

  return loans.map((l) => ({
    loanId: l.id,
    memberNo: l.user.memberProfile?.memberNo ?? '',
    memberName: l.user.name,
    memberEmail: l.user.email,
    phone: l.user.memberProfile?.phone ?? '',
    bookTitle: l.copy.book.title,
    barcode: l.copy.barcode,
    dueAt: l.dueAt.toISOString(),
    overdueDays: calculateOverdueDays(l.dueAt, now),
    unpaidFine: l.fines.reduce((sum, f) => sum + Number(f.amount), 0),
  }));
}

export async function reportActiveMembers() {
  const members = await prisma.user.findMany({
    where: { role: UserRole.member },
    include: {
      memberProfile: true,
      _count: {
        select: {
          loans: true,
        },
      },
      loans: {
        where: { returnedAt: null },
        select: { id: true },
      },
      fines: {
        where: { status: FineStatus.unpaid },
        select: { amount: true },
      },
    },
    orderBy: { name: 'asc' },
  });

  return members.map((m) => ({
    userId: m.id,
    memberNo: m.memberProfile?.memberNo ?? '',
    name: m.name,
    email: m.email,
    status: m.status,
    membershipExpiry: m.memberProfile?.membershipExpiry?.toISOString() ?? '',
    activeLoans: m.loans.length,
    totalLoans: m._count.loans,
    unpaidFines: m.fines.reduce((sum, f) => sum + Number(f.amount), 0),
  }));
}

export async function reportFinesCollected() {
  const fines = await prisma.fine.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          name: true,
          email: true,
          memberProfile: { select: { memberNo: true } },
        },
      },
      loan: {
        include: { copy: { include: { book: { select: { title: true } } } } },
      },
    },
  });

  const totals = {
    paid: 0,
    unpaid: 0,
    waived: 0,
  };

  const rows = fines.map((f) => {
    const amount = Number(f.amount);
    totals[f.status] += amount;
    return {
      fineId: f.id,
      memberNo: f.user.memberProfile?.memberNo ?? '',
      memberName: f.user.name,
      bookTitle: f.loan?.copy.book.title ?? '',
      reason: f.reason,
      status: f.status,
      amount,
      createdAt: f.createdAt.toISOString(),
      paidAt: f.paidAt?.toISOString() ?? '',
      waiveReason: f.waiveReason ?? '',
    };
  });

  return { totals, rows };
}

export async function reportInventoryStatus() {
  const grouped = await prisma.copy.groupBy({
    by: ['status'],
    _count: { id: true },
  });

  const totalBooks = await prisma.book.count({ where: { archived: false } });
  const archivedBooks = await prisma.book.count({ where: { archived: true } });

  const byStatus = Object.values(CopyStatus).map((status) => ({
    status,
    count: grouped.find((g) => g.status === status)?._count.id ?? 0,
  }));

  return {
    totalTitles: totalBooks,
    archivedTitles: archivedBooks,
    totalCopies: byStatus.reduce((s, r) => s + r.count, 0),
    byStatus,
  };
}
