import {
  CopyStatus,
  FineReason,
  FineStatus,
  NotificationType,
  Prisma,
  ReservationStatus,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, PaginationMeta } from '../utils/response';
import { getLibrarySettings, LibrarySettings } from './settings.service';
import {
  calculateDueDate,
  calculateOverdueDays,
  calculateOverdueFine,
  evaluateIssueEligibility,
  evaluateRenewalEligibility,
} from './rules';
import { recordAuditLog } from './audit.service';
import { createNotification } from './notifications.service';
import { env } from '../config/env';

export async function computeEffectiveUnpaidFines(
  tx: Prisma.TransactionClient | typeof prisma,
  userId: string,
  settings: LibrarySettings,
  now: Date,
): Promise<number> {
  const [unpaidFinesAgg, overdueOpenLoans] = await Promise.all([
    tx.fine.aggregate({
      where: { userId, status: FineStatus.unpaid },
      _sum: { amount: true },
    }),
    tx.loan.findMany({
      where: { userId, returnedAt: null, dueAt: { lt: now } },
      select: {
        id: true,
        dueAt: true,
        copy: { select: { book: { select: { replacementPrice: true } } } },
        fines: {
          where: { reason: FineReason.overdue, status: FineStatus.unpaid },
          select: { amount: true },
        },
      },
    }),
  ]);

  let total = Number(unpaidFinesAgg._sum.amount ?? 0);

  for (const loan of overdueOpenLoans) {
    const overdueDays = calculateOverdueDays(loan.dueAt, now);
    const liveFine = calculateOverdueFine(
      overdueDays,
      settings.finePerDay,
      loan.copy.book.replacementPrice ? Number(loan.copy.book.replacementPrice) : null,
    );
    const alreadyRecorded = loan.fines.reduce((sum, f) => sum + Number(f.amount), 0);
    if (liveFine > alreadyRecorded) {
      total += liveFine - alreadyRecorded;
    }
  }

  return Number(total.toFixed(2));
}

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

    if (!member.emailVerifiedAt) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Cannot issue copy: this member must verify their email address before borrowing.',
      );
    }

    // Serialize concurrent borrows for the same member
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${member.id}))`;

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

    const [activeLoanCount, unpaidFinesTotal, readyReservation, duplicateActiveLoan] =
      await Promise.all([
        tx.loan.count({ where: { userId: member.id, returnedAt: null } }),
        computeEffectiveUnpaidFines(tx, member.id, settings, now),
        tx.reservation.findFirst({
          where: {
            bookId: copy.bookId,
            userId: member.id,
            status: ReservationStatus.ready,
          },
          orderBy: { createdAt: 'asc' },
        }),
        tx.loan.findFirst({
          where: { userId: member.id, returnedAt: null, copy: { bookId: copy.bookId } },
          select: { id: true },
        }),
      ]);

    if (duplicateActiveLoan) {
      throw new AppError(
        409,
        'ALREADY_BORROWED',
        'Cannot issue copy: member already has an active loan for this book.',
      );
    }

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

    // Atomic conditional copy claim prevents race conditions on the last copy
    const claimed = await tx.copy.updateMany({
      where: { id: copy.id, status: copy.status },
      data: { status: CopyStatus.on_loan },
    });
    if (claimed.count !== 1) {
      throw new AppError(
        409,
        'COPY_UNAVAILABLE',
        'This copy was just borrowed or updated by another request. Please refresh and try again.',
      );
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

/**
 * Self-service borrowing for authenticated verified users.
 * Enforces all lending rules atomically inside PostgreSQL with row-level copy locking
 * so two users cannot borrow the last copy and one user cannot borrow the same book twice.
 */
export async function borrowBook(actor: { id: string; role: UserRole }, bookId: string) {
  const settings = await getLibrarySettings();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    // Serialize concurrent borrow attempts for this user (protects max 5 & duplicate-book checks)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${actor.id}))`;

    const user = await tx.user.findUnique({
      where: { id: actor.id },
      include: { memberProfile: true },
    });

    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Account not found.');
    }

    if (!user.emailVerifiedAt) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email address before borrowing books.',
      );
    }

    if (user.status !== UserStatus.active) {
      throw new AppError(
        403,
        'MEMBER_SUSPENDED',
        'Cannot borrow: your account is currently suspended.',
      );
    }

    if (user.role === UserRole.member) {
      if (!user.memberProfile || user.memberProfile.membershipExpiry.getTime() < now.getTime()) {
        throw new AppError(
          409,
          'MEMBERSHIP_EXPIRED',
          'Cannot borrow: your library card has expired. Please renew membership at the desk.',
        );
      }
    }

    const book = await tx.book.findUnique({
      where: { id: bookId },
      select: { id: true, title: true, isbn: true, archived: true },
    });

    if (!book || book.archived) {
      throw new AppError(404, 'BOOK_NOT_FOUND', 'This book is not available for borrowing.');
    }

    const [activeLoanCount, unpaidFinesTotal, duplicateLoan, readyReservation] =
      await Promise.all([
        tx.loan.count({ where: { userId: user.id, returnedAt: null } }),
        computeEffectiveUnpaidFines(tx, user.id, settings, now),
        tx.loan.findFirst({
          where: { userId: user.id, returnedAt: null, copy: { bookId } },
          select: { id: true },
        }),
        tx.reservation.findFirst({
          where: { bookId, userId: user.id, status: ReservationStatus.ready },
          orderBy: { createdAt: 'asc' },
        }),
      ]);

    if (duplicateLoan) {
      throw new AppError(
        409,
        'ALREADY_BORROWED',
        'You already have a copy of this book borrowed.',
      );
    }

    if (activeLoanCount >= settings.maxLoans) {
      throw new AppError(
        409,
        'LOAN_LIMIT_REACHED',
        `You already have ${activeLoanCount} active loans (maximum is ${settings.maxLoans}). Return a book before borrowing another.`,
      );
    }

    if (unpaidFinesTotal > settings.maxUnpaidFines) {
      throw new AppError(
        409,
        'UNPAID_FINES_EXCEEDED',
        `Borrowing is paused while unpaid fines ($${unpaidFinesTotal.toFixed(2)}) exceed $${settings.maxUnpaidFines.toFixed(2)}.`,
      );
    }

    // Lock a copy row with FOR UPDATE SKIP LOCKED so concurrent borrowers never claim the same last copy
    type LockedCopy = { id: string; barcode: string; shelf_location: string };
    let claimedCopy: LockedCopy | null = null;
    let usedReadyReservation = false;

    if (readyReservation) {
      const reservedRows = await tx.$queryRaw<LockedCopy[]>`
        SELECT id, barcode, shelf_location
        FROM copies
        WHERE book_id = ${bookId} AND status = 'reserved'::"CopyStatus"
        ORDER BY barcode ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;
      if (reservedRows.length > 0) {
        const updated = await tx.copy.updateMany({
          where: { id: reservedRows[0].id, status: CopyStatus.reserved },
          data: { status: CopyStatus.on_loan },
        });
        if (updated.count === 1) {
          claimedCopy = reservedRows[0];
          usedReadyReservation = true;
        }
      }
    }

    if (!claimedCopy) {
      const availableRows = await tx.$queryRaw<LockedCopy[]>`
        SELECT id, barcode, shelf_location
        FROM copies
        WHERE book_id = ${bookId} AND status = 'available'::"CopyStatus"
        ORDER BY barcode ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;
      if (availableRows.length > 0) {
        const updated = await tx.copy.updateMany({
          where: { id: availableRows[0].id, status: CopyStatus.available },
          data: { status: CopyStatus.on_loan },
        });
        if (updated.count === 1) {
          claimedCopy = availableRows[0];
        }
      }
    }

    if (!claimedCopy) {
      throw new AppError(
        409,
        'NO_COPIES_AVAILABLE',
        'All copies of this book are currently checked out. Place a reservation to join the queue.',
      );
    }

    const dueAt = calculateDueDate(now, settings.loanDays, settings.holidays);

    const loan = await tx.loan.create({
      data: {
        copyId: claimedCopy.id,
        userId: user.id,
        issuedBy: user.id,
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
      },
    });

    if (usedReadyReservation && readyReservation) {
      await tx.reservation.update({
        where: { id: readyReservation.id },
        data: { status: ReservationStatus.fulfilled },
      });
    } else {
      // Fulfill any waiting reservation for this same user if somehow one existed
      await tx.reservation.updateMany({
        where: { bookId, userId: user.id, status: ReservationStatus.waiting },
        data: { status: ReservationStatus.cancelled },
      });
    }

    await recordAuditLog(
      {
        actorId: user.id,
        action: 'LOAN_SELF_BORROWED',
        entity: 'loan',
        entityId: loan.id,
        details: {
          copyBarcode: claimedCopy.barcode,
          bookTitle: book.title,
          dueAt: dueAt.toISOString(),
          fromReservation: usedReadyReservation,
        },
      },
      tx,
    );

    const [availableCopies, totalCopies] = await Promise.all([
      tx.copy.count({ where: { bookId, status: CopyStatus.available } }),
      tx.copy.count({ where: { bookId, status: { not: CopyStatus.withdrawn } } }),
    ]);

    return {
      ...loan,
      loanDays: settings.loanDays,
      maxRenewals: settings.maxRenewals,
      availableCopies,
      totalCopies,
    };
  });
}

export async function returnLoan(
  actor: { id: string; role: UserRole },
  input: { loanId?: string; barcode?: string; condition?: string },
) {
  const settings = await getLibrarySettings();
  const now = new Date();
  const isStaff = actor.role === UserRole.librarian || actor.role === UserRole.admin;

  let notifyPayload: {
    userId: string;
    emailTo: string;
    type: NotificationType;
    message: string;
    ctaLabel: string;
    ctaUrl: string;
  } | null = null;
  let fineNotifyPayload: {
    userId: string;
    emailTo: string;
    type: NotificationType;
    message: string;
  } | null = null;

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
      : input.barcode && isStaff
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

    if (!isStaff && loan.userId !== actor.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only return your own borrowed books.');
    }

    if (loan.returnedAt) {
      throw new AppError(409, 'LOAN_ALREADY_RETURNED', 'This loan has already been returned.');
    }

    // Atomically mark loan returned so concurrent return requests cannot double-promote/double-fine
    const closed = await tx.loan.updateMany({
      where: { id: loan.id, returnedAt: null },
      data: { returnedAt: now },
    });
    if (closed.count !== 1) {
      throw new AppError(409, 'LOAN_ALREADY_RETURNED', 'This loan has already been returned.');
    }

    const updatedLoan = await tx.loan.findUniqueOrThrow({ where: { id: loan.id } });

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
        emailTo: loan.user.email,
        type: NotificationType.fine_added,
        message: `"${loan.copy.book.title}" was returned ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'} late. An overdue fine of $${fineAmount.toFixed(2)} has been added to your account.`,
      };
    }

    // Check waiting reservation queue (strict FIFO)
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
      const holdUntilStr = expiresAt.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      notifyPayload = {
        userId: nextWaiting.userId,
        emailTo: nextWaiting.user.email,
        type: NotificationType.reservation_ready,
        message: `Good news! Your reserved copy of "${loan.copy.book.title}" (${loan.copy.barcode}) is now on hold for you for ${settings.holdDays} days (until ${holdUntilStr}). Borrow it online or pick it up at the circulation desk before the hold expires.`,
        ctaLabel: 'Borrow reserved book',
        ctaUrl: `${env.APP_URL}/my-books?tab=reservations`,
      };
    }

    await tx.copy.update({
      where: { id: loan.copyId },
      data: {
        status: nextCopyStatus,
        ...(isStaff && input.condition ? { condition: input.condition.trim() } : {}),
      },
    });

    await recordAuditLog(
      {
        actorId: actor.id,
        action: isStaff ? 'LOAN_RETURNED' : 'LOAN_SELF_RETURNED',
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
  const now = new Date();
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
              replacementPrice: true,
              bookAuthors: { include: { author: { select: { name: true } } } },
            },
          },
        },
      },
      fines: { select: { id: true, amount: true, status: true, reason: true } },
    },
  });

  const activeBookIds = Array.from(
    new Set(loans.filter((l) => l.returnedAt === null).map((l) => l.copy.book.id)),
  );
  const waitingCountsRaw =
    activeBookIds.length > 0
      ? await prisma.reservation.groupBy({
          by: ['bookId'],
          where: { bookId: { in: activeBookIds }, status: ReservationStatus.waiting },
          _count: { id: true },
        })
      : [];
  const waitingCountMap = new Map(waitingCountsRaw.map((row) => [row.bookId, row._count.id]));

  const active = loans
    .filter((l) => l.returnedAt === null)
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  const history = loans
    .filter((l) => l.returnedAt !== null)
    .sort((a, b) => (b.returnedAt?.getTime() ?? 0) - (a.returnedAt?.getTime() ?? 0));

  const format = (l: (typeof loans)[number]) => {
    const isReturned = l.returnedAt !== null;
    const msDiff = l.dueAt.getTime() - now.getTime();
    const isOverdue = !isReturned && msDiff < 0;
    const overdueDays = isOverdue ? calculateOverdueDays(l.dueAt, now) : 0;
    const daysLeft = isReturned ? 0 : isOverdue ? -overdueDays : Math.ceil(msDiff / 86400000);
    const isDueSoon = !isReturned && !isOverdue && daysLeft <= 3;

    const liveFine = isOverdue
      ? calculateOverdueFine(
          overdueDays,
          settings.finePerDay,
          l.copy.book.replacementPrice ? Number(l.copy.book.replacementPrice) : null,
        )
      : 0;
    const recordedUnpaidFine = l.fines
      .filter((f) => f.status === FineStatus.unpaid)
      .reduce((sum, f) => sum + Number(f.amount), 0);
    const estimatedFine = isReturned
      ? l.fines.reduce((sum, f) => sum + Number(f.amount), 0)
      : Math.max(recordedUnpaidFine, liveFine);

    const waitingQueueCount = isReturned ? 0 : (waitingCountMap.get(l.copy.book.id) ?? 0);

    return {
      id: l.id,
      issuedAt: l.issuedAt,
      dueAt: l.dueAt,
      returnedAt: l.returnedAt,
      renewCount: l.renewCount,
      maxRenewals: settings.maxRenewals,
      renewalsRemaining: Math.max(0, settings.maxRenewals - l.renewCount),
      daysLeft,
      overdueDays,
      isDueSoon,
      isOverdue,
      estimatedFine: Number(estimatedFine.toFixed(2)),
      waitingQueueCount,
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
    };
  };

  return {
    active: active.map(format),
    history: history.map(format),
    rules: {
      loanDays: settings.loanDays,
      maxLoans: settings.maxLoans,
      maxRenewals: settings.maxRenewals,
      holdDays: settings.holdDays,
      finePerDay: settings.finePerDay,
      maxUnpaidFines: settings.maxUnpaidFines,
    },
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
