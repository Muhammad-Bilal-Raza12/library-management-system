import { CopyStatus, NotificationType, ReservationStatus, UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/response';
import { getLibrarySettings } from './settings.service';
import { calculateDueDate } from './rules';
import { createNotification } from './notifications.service';
import { recordAuditLog } from './audit.service';

export async function createReservation(userId: string, bookId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { memberProfile: true },
  });
  if (!user || !user.emailVerifiedAt) {
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Please verify your email address before placing a reservation.',
    );
  }
  if (user.status !== UserStatus.active) {
    throw new AppError(403, 'MEMBER_SUSPENDED', 'Suspended accounts cannot place reservations.');
  }

  const book = await prisma.book.findUnique({
    where: { id: bookId },
    include: { copies: { where: { status: { not: CopyStatus.withdrawn } } } },
  });
  if (!book || book.archived) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'This book is not available for reservation.');
  }

  const availableCount = book.copies.filter((c) => c.status === CopyStatus.available).length;
  if (availableCount > 0) {
    throw new AppError(
      409,
      'COPIES_AVAILABLE',
      `${availableCount} ${availableCount === 1 ? 'copy is' : 'copies are'} currently on the shelf. Borrow directly at the circulation desk.`,
    );
  }

  const existing = await prisma.reservation.findFirst({
    where: {
      bookId,
      userId,
      status: { in: [ReservationStatus.waiting, ReservationStatus.ready] },
    },
  });
  if (existing) {
    throw new AppError(
      409,
      'ALREADY_RESERVED',
      'You already have an active reservation for this title.',
    );
  }

  const activeLoanOfSameBook = await prisma.loan.findFirst({
    where: { userId, returnedAt: null, copy: { bookId } },
  });
  if (activeLoanOfSameBook) {
    throw new AppError(
      409,
      'ALREADY_BORROWED',
      'You currently have a copy of this title checked out.',
    );
  }

  const created = await prisma.reservation.create({
    data: {
      bookId,
      userId,
      status: ReservationStatus.waiting,
    },
    include: {
      book: { select: { id: true, title: true, isbn: true } },
    },
  });

  const aheadCount = await prisma.reservation.count({
    where: {
      bookId,
      status: ReservationStatus.waiting,
      createdAt: { lt: created.createdAt },
    },
  });

  return {
    ...created,
    queuePosition: aheadCount + 1,
    peopleAhead: aheadCount,
  };
}

export async function listReservations(actor: { id: string; role: UserRole }, allForStaff = false) {
  const isStaff = actor.role === UserRole.librarian || actor.role === UserRole.admin;
  const where = isStaff && allForStaff ? {} : { userId: actor.id };

  const reservations = await prisma.reservation.findMany({
    where,
    orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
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

  // Compute live queue position for waiting reservations
  const waitingBookIds = Array.from(
    new Set(
      reservations
        .filter((r) => r.status === ReservationStatus.waiting)
        .map((r) => r.bookId),
    ),
  );

  const allWaitingForBooks = waitingBookIds.length
    ? await prisma.reservation.findMany({
        where: { bookId: { in: waitingBookIds }, status: ReservationStatus.waiting },
        orderBy: { createdAt: 'asc' },
        select: { id: true, bookId: true },
      })
    : [];

  return reservations.map((r) => {
    let queuePosition: number | null = null;
    if (r.status === ReservationStatus.waiting) {
      const bookQueue = allWaitingForBooks.filter((w) => w.bookId === r.bookId);
      const idx = bookQueue.findIndex((w) => w.id === r.id);
      queuePosition = idx >= 0 ? idx + 1 : null;
    }

    return {
      id: r.id,
      bookId: r.bookId,
      userId: r.userId,
      status: r.status,
      createdAt: r.createdAt,
      readyAt: r.readyAt,
      expiresAt: r.expiresAt,
      queuePosition,
      peopleAhead: queuePosition ? queuePosition - 1 : 0,
      book: {
        id: r.book.id,
        title: r.book.title,
        isbn: r.book.isbn,
        coverUrl: r.book.coverUrl,
        authors: r.book.bookAuthors.map((ba) => ba.author.name),
      },
      user: r.user,
    };
  });
}

async function handOffReservedCopyOrRelease(bookId: string, now: Date) {
  const settings = await getLibrarySettings();

  let notifyNext: { userId: string; type: NotificationType; message: string } | null = null;

  await prisma.$transaction(async (tx) => {
    const reservedCopy = await tx.copy.findFirst({
      where: { bookId, status: CopyStatus.reserved },
      include: { book: { select: { title: true } } },
    });

    if (!reservedCopy) return;

    const nextWaiting = await tx.reservation.findFirst({
      where: { bookId, status: ReservationStatus.waiting },
      orderBy: { createdAt: 'asc' },
    });

    if (nextWaiting) {
      const expiresAt = calculateDueDate(now, settings.holdDays, settings.holidays);
      await tx.reservation.update({
        where: { id: nextWaiting.id },
        data: {
          status: ReservationStatus.ready,
          readyAt: now,
          expiresAt,
        },
      });
      notifyNext = {
        userId: nextWaiting.userId,
        type: NotificationType.reservation_ready,
        message: `Your reserved copy of "${reservedCopy.book.title}" (${reservedCopy.barcode}) is ready for pickup until ${expiresAt.toDateString()}.`,
      };
    } else {
      await tx.copy.update({
        where: { id: reservedCopy.id },
        data: { status: CopyStatus.available },
      });
    }
  });

  if (notifyNext) {
    await createNotification(notifyNext);
  }
}

export async function cancelReservation(
  actor: { id: string; role: UserRole },
  reservationId: string,
) {
  const reservation = await prisma.reservation.findUnique({ where: { id: reservationId } });
  if (!reservation) {
    throw new AppError(404, 'RESERVATION_NOT_FOUND', 'The requested reservation could not be found.');
  }

  const isStaff = actor.role === UserRole.librarian || actor.role === UserRole.admin;
  if (!isStaff && reservation.userId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own reservations.');
  }

  if (
    reservation.status !== ReservationStatus.waiting &&
    reservation.status !== ReservationStatus.ready
  ) {
    throw new AppError(
      409,
      'RESERVATION_NOT_ACTIVE',
      `Reservation is already ${reservation.status}.`,
    );
  }

  const wasReady = reservation.status === ReservationStatus.ready;

  await prisma.reservation.update({
    where: { id: reservationId },
    data: { status: ReservationStatus.cancelled },
  });

  if (isStaff) {
    await recordAuditLog({
      actorId: actor.id,
      action: 'RESERVATION_CANCELLED',
      entity: 'reservation',
      entityId: reservationId,
      details: { bookId: reservation.bookId, wasReady },
    });
  }

  if (wasReady) {
    await handOffReservedCopyOrRelease(reservation.bookId, new Date());
  }

  return { id: reservationId, status: ReservationStatus.cancelled };
}

export async function expireReadyHolds(now = new Date()): Promise<number> {
  const expired = await prisma.reservation.findMany({
    where: {
      status: ReservationStatus.ready,
      expiresAt: { lt: now },
    },
    orderBy: { expiresAt: 'asc' },
  });

  for (const res of expired) {
    await prisma.reservation.update({
      where: { id: res.id },
      data: { status: ReservationStatus.expired },
    });
    await handOffReservedCopyOrRelease(res.bookId, now);
  }

  return expired.length;
}
