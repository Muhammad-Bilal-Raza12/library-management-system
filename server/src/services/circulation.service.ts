import {
  CopyStatus,
  FineReason,
  FineStatus,
  NotificationType,
  ReservationStatus,
  UserRole,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, PaginationMeta } from '../utils/response';
import { getLibrarySettings } from './settings.service';
import {
  calculateDueDate,
  calculateOverdueDays,
  calculateOverdueFine,
  evaluateIssueEligibility,
  evaluateRenewalEligibility,
} from './rules';
import { recordAuditLog } from './audit.service';
import { createNotification } from './notifications.service';

export async function issueLoan(
  actorId: string,
  input: { memberNo?: string; userId?: string; barcode?: string; copyId?: string },
) {
  const settings = await getLibrarySettings();
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const member = input.userId
      ? await tx.user.findUnique({
          where: { id: input.userId },
          include: { memberProfile: true },
        })
      : input.memberNo
        ? await tx.user.findFirst({
            where: {
              memberProfile: {
                memberNo: { equals: input.memberNo.trim(), mode: 'insensitive' },
              },
            },
            include: { memberProfile: true },
          })
        : null;

    if (!member) {
      throw new AppError(
        404,
        'MEMBER_NOT_FOUND',
        'No member account matched that member number or ID.',
      );
    }

    const copy = input.copyId
      ? await tx.copy.findUnique({
          where: { id: input.copyId },
          include: { book: true },
        })
      : input.barcode
        ? await tx.copy.findFirst({
            where: { barcode: { equals: input.barcode.trim(), mode: 'insensitive' } },
            include: { book: true },
          })
        : null;

    if (!copy) {
      throw new AppError(404, 'COPY_NOT_FOUND', 'No physical copy matched that barcode.');
    }

    const [activeLoanCount, unpaidFinesAgg, readyReservation] = await Promise.all([
      tx.loan.count({ where: { userId: member.id, returnedAt: null } }),
      tx.fine.aggregate({
        where: { userId: member.id, status: FineStatus.unpaid },
        _sum: { amount: true },
      }),
      tx.reservation.findFirst({
        where: {
          bookId: copy.bookId,
          userId: member.id,
          status: ReservationStatus.ready,
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const unpaidFinesTotal = Number(unpaidFinesAgg._sum.amount ?? 0);

    const eligibility = evaluateIssueEligibility({
      memberStatus: member.status,
      membershipExpiry: member.memberProfile?.membershipExpiry ?? null,
      now,
      activeLoanCount,
      maxLoans: settings.maxLoans,
      unpaidFinesTotal,
      maxUnpaidFines: settings.maxUnpaidFines,
      copyStatus: copy.status,
      isReservedForThisMember: Boolean(readyReservation),
    });

    if (!eligibility.allowed) {
      throw new AppError(409, eligibility.code ?? 'ISSUE_BLOCKED', eligibility.reason!);
    }

    const dueAt = calculateDueDate(now, settings.loanDays, settings.holidays);

    const loan = await tx.loan.create({
      data: {
        copyId: copy.id,
        userId: member.id,
        issuedBy: actorId,
        issuedAt: now,
        dueAt,
        renewCount: 0,
      },
      include: {
        copy: {
          include: {
            book: { select: { id: true, title: true, isbn: true } },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            memberProfile: { select: { memberNo: true } },
          },
        },
      },
    });

    await tx.copy.update({
      where: { id: copy.id },
      data: { status: CopyStatus.on_loan },
    });

    if (readyReservation) {
      await tx.reservation.update({
        where: { id: readyReservation.id },
        data: { status: ReservationStatus.fulfilled },
      });
    }

    await recordAuditLog(
      {
        actorId,
        action: 'LOAN_ISSUED',
        entity: 'loan',
        entityId: loan.id,
        details: {
          copyBarcode: copy.barcode,
          bookTitle: copy.book.title,
          memberNo: member.memberProfile?.memberNo ?? member.email,
          dueAt: dueAt.toISOString(),
        },
      },
      tx,
    );

    return loan;
  });

  return result;
}

export async function returnLoan(
  actorId: string,
  input: { loanId?: string; barcode?: string; condition?: string },
) {
  const settings = await getLibrarySettings();
  const now = new Date();

  let notifyPayload: { userId: string; type: NotificationType; message: string } | null = null;
  let fineNotifyPayload: { userId: string; type: NotificationType; message: string } | null = null;

  const outcome = await prisma.$transaction(async (tx) => {
    const loan = input.loanId
      ? await tx.loan.findUnique({
          where: { id: input.loanId },
          include: {
            copy: { include: { book: true } },
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                memberProfile: { select: { memberNo: true } },
              },
            },
          },
        })
      : input.barcode
        ? await tx.loan.findFirst({
            where: {
              returnedAt: null,
              copy: { barcode: { equals: input.barcode.trim(), mode: 'insensitive' } },
            },
            include: {
              copy: { include: { book: true } },
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  memberProfile: { select: { memberNo: true } },
                },
              },
            },
          })
        : null;

    if (!loan) {
      throw new AppError(404, 'LOAN_NOT_FOUND', 'No open loan was found for that barcode or ID.');
    }

    if (loan.returnedAt) {
      throw new AppError(409, 'LOAN_ALREADY_RETURNED', 'This loan has already been returned.');
    }

    const updatedLoan = await tx.loan.update({
      where: { id: loan.id },
      data: { returnedAt: now },
    });

    const overdueDays = calculateOverdueDays(loan.dueAt, now);
    const fineAmount = calculateOverdueFine(
      overdueDays,
      settings.finePerDay,
      loan.copy.book.replacementPrice ? Number(loan.copy.book.replacementPrice) : null,
    );

    let fineRecord = null;
    if (fineAmount > 0) {
      const existingFine = await tx.fine.findFirst({
        where: { loanId: loan.id, reason: FineReason.overdue },
      });

      if (existingFine) {
        fineRecord = await tx.fine.update({
          where: { id: existingFine.id },
          data: { amount: fineAmount },
        });
      } else {
        fineRecord = await tx.fine.create({
          data: {
            loanId: loan.id,
            userId: loan.userId,
            amount: fineAmount,
            reason: FineReason.overdue,
            status: FineStatus.unpaid,
          },
        });
      }

      fineNotifyPayload = {
        userId: loan.userId,
        type: NotificationType.fine_added,
        message: `"${loan.copy.book.title}" was returned ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'} late. An overdue fine of $${fineAmount.toFixed(2)} has been added to your account.`,
      };
    }

    // Check waiting reservation queue (FIFO)
    const nextWaiting = await tx.reservation.findFirst({
      where: { bookId: loan.copy.bookId, status: ReservationStatus.waiting },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    let nextCopyStatus: CopyStatus = CopyStatus.available;
    let promotedReservation = null;

    if (nextWaiting) {
      nextCopyStatus = CopyStatus.reserved;
      const expiresAt = calculateDueDate(now, settings.holdDays, settings.holidays);
      promotedReservation = await tx.reservation.update({
        where: { id: nextWaiting.id },
        data: {
          status: ReservationStatus.ready,
          readyAt: now,
          expiresAt,
        },
      });
      notifyPayload = {
        userId: nextWaiting.userId,
        type: NotificationType.reservation_ready,
        message: `Your reserved copy of "${loan.copy.book.title}" (${loan.copy.barcode}) is ready for pickup at the circulation desk until ${expiresAt.toDateString()}.`,
      };
    }

    await tx.copy.update({
      where: { id: loan.copyId },
      data: {
        status: nextCopyStatus,
        ...(input.condition ? { condition: input.condition.trim() } : {}),
      },
    });

    await recordAuditLog(
      {
        actorId,
        action: 'LOAN_RETURNED',
        entity: 'loan',
        entityId: loan.id,
        details: {
          copyBarcode: loan.copy.barcode,
          bookTitle: loan.copy.book.title,
          overdueDays,
          fineAmount,
          nextCopyStatus,
          promotedReservationId: promotedReservation?.id ?? null,
        },
      },
      tx,
    );

    return {
      loan: {
        ...updatedLoan,
        copy: {
          id: loan.copy.id,
          barcode: loan.copy.barcode,
          shelfLocation: loan.copy.shelfLocation,
          status: nextCopyStatus,
          book: {
            id: loan.copy.book.id,
            title: loan.copy.book.title,
            isbn: loan.copy.book.isbn,
          },
        },
        user: loan.user,
      },
      overdueDays,
      fine: fineRecord
        ? {
            id: fineRecord.id,
            amount: Number(fineRecord.amount),
            status: fineRecord.status,
            reason: fineRecord.reason,
          }
        : null,
      heldForNextMember: promotedReservation
        ? {
            reservationId: promotedReservation.id,
            memberName: nextWaiting!.user.name,
            expiresAt: promotedReservation.expiresAt,
          }
        : null,
    };
  });

  if (fineNotifyPayload) {
    await createNotification(fineNotifyPayload);
  }
  if (notifyPayload) {
    await createNotification(notifyPayload);
  }

  return outcome;
}

export async function renewLoan(actor: { id: string; role: UserRole }, loanId: string) {
  const settings = await getLibrarySettings();
  const now = new Date();

  const loan = await prisma.loan.findUnique({
    where: { id: loanId },
    include: {
      copy: { include: { book: { select: { id: true, title: true } } } },
    },
  });

  if (!loan) {
    throw new AppError(404, 'LOAN_NOT_FOUND', 'The requested loan could not be found.');
  }

  const isStaff = actor.role === UserRole.librarian || actor.role === UserRole.admin;
  if (!isStaff && loan.userId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only renew your own loans.');
  }

  const waitingReservationsCount = await prisma.reservation.count({
    where: {
      bookId: loan.copy.bookId,
      status: ReservationStatus.waiting,
    },
  });

  const eligibility = evaluateRenewalEligibility({
    returnedAt: loan.returnedAt,
    dueAt: loan.dueAt,
    now,
    renewCount: loan.renewCount,
    maxRenewals: settings.maxRenewals,
    waitingReservationsCount,
  });

  if (!eligibility.allowed) {
    throw new AppError(409, eligibility.code ?? 'RENEWAL_BLOCKED', eligibility.reason!);
  }

  const newDueAt = calculateDueDate(now, settings.loanDays, settings.holidays);

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.loan.update({
      where: { id: loanId },
      data: {
        dueAt: newDueAt,
        renewCount: loan.renewCount + 1,
      },
      include: {
        copy: {
          include: { book: { select: { id: true, title: true, isbn: true } } },
        },
      },
    });

    if (isStaff) {
      await recordAuditLog(
        {
          actorId: actor.id,
          action: 'LOAN_RENEWED',
          entity: 'loan',
          entityId: loanId,
          details: { newDueAt: newDueAt.toISOString(), renewCount: res.renewCount },
        },
        tx,
      );
    }

    return res;
  });

  return {
    ...updated,
    renewalsRemaining: Math.max(0, settings.maxRenewals - updated.renewCount),
  };
}

export async function listMyLoans(userId: string) {
  const settings = await getLibrarySettings();
  const loans = await prisma.loan.findMany({
    where: { userId },
    orderBy: [{ returnedAt: 'asc' }, { dueAt: 'asc' }],
    include: {
      copy: {
        include: {
          book: {
            select: {
              id: true,
              title: true,
              isbn: true,
              coverUrl: true,
              bookAuthors: { include: { author: { select: { name: true } } } },
            },
          },
        },
      },
      fines: { select: { id: true, amount: true, status: true, reason: true } },
    },
  });

  const active = loans
    .filter((l) => l.returnedAt === null)
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  const history = loans
    .filter((l) => l.returnedAt !== null)
    .sort((a, b) => (b.returnedAt?.getTime() ?? 0) - (a.returnedAt?.getTime() ?? 0));

  const format = (l: (typeof loans)[number]) => ({
    id: l.id,
    issuedAt: l.issuedAt,
    dueAt: l.dueAt,
    returnedAt: l.returnedAt,
    renewCount: l.renewCount,
    maxRenewals: settings.maxRenewals,
    renewalsRemaining: Math.max(0, settings.maxRenewals - l.renewCount),
    copy: {
      id: l.copy.id,
      barcode: l.copy.barcode,
      shelfLocation: l.copy.shelfLocation,
    },
    book: {
      id: l.copy.book.id,
      title: l.copy.book.title,
      isbn: l.copy.book.isbn,
      coverUrl: l.copy.book.coverUrl,
      authors: l.copy.book.bookAuthors.map((ba) => ba.author.name),
    },
    fines: l.fines.map((f) => ({ ...f, amount: Number(f.amount) })),
  });

  return {
    active: active.map(format),
    history: history.map(format),
  };
}

export async function listStaffLoans(input: {
  status?: 'open' | 'overdue' | 'returned';
  q?: string;
  page: number;
  limit: number;
}) {
  const now = new Date();
  const where: Record<string, unknown> = {};

  if (input.status === 'open') {
    where.returnedAt = null;
  } else if (input.status === 'overdue') {
    where.returnedAt = null;
    where.dueAt = { lt: now };
  } else if (input.status === 'returned') {
    where.returnedAt = { not: null };
  }

  if (input.q && input.q.trim()) {
    const term = input.q.trim();
    where.OR = [
      { copy: { barcode: { contains: term, mode: 'insensitive' } } },
      { copy: { book: { title: { contains: term, mode: 'insensitive' } } } },
      { user: { name: { contains: term, mode: 'insensitive' } } },
      { user: { memberProfile: { memberNo: { contains: term, mode: 'insensitive' } } } },
    ];
  }

  const skip = (input.page - 1) * input.limit;
  const [total, loans] = await Promise.all([
    prisma.loan.count({ where }),
    prisma.loan.findMany({
      where,
      orderBy: [{ returnedAt: 'asc' }, { dueAt: 'asc' }],
      skip,
      take: input.limit,
      include: {
        copy: {
          include: { book: { select: { id: true, title: true, isbn: true } } },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            memberProfile: { select: { memberNo: true } },
          },
        },
        issuer: { select: { id: true, name: true } },
      },
    }),
  ]);

  const pagination: PaginationMeta = {
    page: input.page,
    limit: input.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / input.limit)),
  };

  return { items: loans, pagination };
}
