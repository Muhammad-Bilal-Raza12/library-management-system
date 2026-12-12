import { FineReason, FineStatus, NotificationType, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, PaginationMeta } from '../utils/response';
import { recordAuditLog } from './audit.service';
import { createNotification } from './notifications.service';

export async function listFines(
  actor: { id: string; role: UserRole },
  filters: { status?: FineStatus; userId?: string; page: number; limit: number },
) {
  const isStaff = actor.role === UserRole.librarian || actor.role === UserRole.admin;
  const where: Record<string, unknown> = {};

  if (!isStaff) {
    where.userId = actor.id;
  } else if (filters.userId) {
    where.userId = filters.userId;
  }

  if (filters.status) {
    where.status = filters.status;
  }

  const skip = (filters.page - 1) * filters.limit;
  const [total, fines, unpaidSum] = await Promise.all([
    prisma.fine.count({ where }),
    prisma.fine.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      skip,
      take: filters.limit,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            memberProfile: { select: { memberNo: true } },
          },
        },
        loan: {
          include: {
            copy: {
              include: { book: { select: { id: true, title: true } } },
            },
          },
        },
        waiver: { select: { id: true, name: true } },
      },
    }),
    prisma.fine.aggregate({
      where: { ...where, status: FineStatus.unpaid },
      _sum: { amount: true },
    }),
  ]);

  const pagination: PaginationMeta = {
    page: filters.page,
    limit: filters.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.limit)),
  };

  return {
    items: fines.map((f) => ({
      id: f.id,
      loanId: f.loanId,
      userId: f.userId,
      amount: Number(f.amount),
      reason: f.reason,
      status: f.status,
      waiveReason: f.waiveReason,
      createdAt: f.createdAt,
      paidAt: f.paidAt,
      waivedBy: f.waiver,
      user: f.user,
      bookTitle: f.loan?.copy.book.title ?? null,
      copyBarcode: f.loan?.copy.barcode ?? null,
    })),
    unpaidTotal: Number(unpaidSum._sum.amount ?? 0),
    pagination,
  };
}

export async function createManualFine(
  actorId: string,
  input: { userId: string; loanId?: string; amount: number; reason: FineReason },
) {
  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!user) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'The selected member account does not exist.');
  }

  const fine = await prisma.$transaction(async (tx) => {
    const created = await tx.fine.create({
      data: {
        userId: input.userId,
        loanId: input.loanId ?? null,
        amount: input.amount,
        reason: input.reason,
        status: FineStatus.unpaid,
      },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'FINE_CREATED',
        entity: 'fine',
        entityId: created.id,
        details: { userId: input.userId, amount: input.amount, reason: input.reason },
      },
      tx,
    );
    return created;
  });

  await createNotification({
    userId: input.userId,
    type: NotificationType.fine_added,
    message: `A ${input.reason} fine of $${input.amount.toFixed(2)} has been added to your library account.`,
  });

  return { ...fine, amount: Number(fine.amount) };
}

export async function payFine(actorId: string, fineId: string) {
  const fine = await prisma.fine.findUnique({ where: { id: fineId } });
  if (!fine) {
    throw new AppError(404, 'FINE_NOT_FOUND', 'The requested fine record could not be found.');
  }
  if (fine.status !== FineStatus.unpaid) {
    throw new AppError(409, 'FINE_ALREADY_SETTLED', `This fine is already marked as ${fine.status}.`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.fine.update({
      where: { id: fineId },
      data: {
        status: FineStatus.paid,
        paidAt: new Date(),
      },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'FINE_PAID',
        entity: 'fine',
        entityId: fineId,
        details: { amount: Number(fine.amount), userId: fine.userId },
      },
      tx,
    );
    return res;
  });

  return { ...updated, amount: Number(updated.amount) };
}

export async function waiveFine(actorId: string, fineId: string, reason: string) {
  const fine = await prisma.fine.findUnique({ where: { id: fineId } });
  if (!fine) {
    throw new AppError(404, 'FINE_NOT_FOUND', 'The requested fine record could not be found.');
  }
  if (fine.status !== FineStatus.unpaid) {
    throw new AppError(409, 'FINE_ALREADY_SETTLED', `This fine is already marked as ${fine.status}.`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.fine.update({
      where: { id: fineId },
      data: {
        status: FineStatus.waived,
        waivedBy: actorId,
        waiveReason: reason.trim(),
      },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'FINE_WAIVED',
        entity: 'fine',
        entityId: fineId,
        details: { amount: Number(fine.amount), userId: fine.userId, reason: reason.trim() },
      },
      tx,
    );
    return res;
  });

  return { ...updated, amount: Number(updated.amount) };
}
