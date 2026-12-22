import argon2 from 'argon2';
import { UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, PaginationMeta } from '../utils/response';
import { recordAuditLog } from './audit.service';

export async function listStaffAccounts() {
  return prisma.user.findMany({
    where: { role: { in: [UserRole.librarian, UserRole.admin] } },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
    },
  });
}

export async function createStaffAccount(
  actorId: string,
  input: { name: string; email: string; password: string; role: 'librarian' | 'admin' },
) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email address already exists.');
  }

  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name.trim(),
        email,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: input.role,
        status: UserStatus.active,
      },
      select: { id: true, name: true, email: true, role: true, status: true, createdAt: true },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'STAFF_CREATED',
        entity: 'user',
        entityId: user.id,
        details: { email: user.email, role: user.role },
      },
      tx,
    );
    return user;
  });
}

export async function updateStaffAccount(
  actorId: string,
  staffId: string,
  input: { name?: string; role?: 'librarian' | 'admin'; status?: UserStatus },
) {
  if (actorId === staffId && input.status === UserStatus.suspended) {
    throw new AppError(409, 'SELF_SUSPEND_BLOCKED', 'You cannot suspend your own administrator account.');
  }

  const existing = await prisma.user.findUnique({ where: { id: staffId } });
  if (!existing || existing.role === UserRole.member) {
    throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff account not found.');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: staffId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      select: { id: true, name: true, email: true, role: true, status: true, createdAt: true },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'STAFF_UPDATED',
        entity: 'user',
        entityId: staffId,
        details: input,
      },
      tx,
    );
    return updated;
  });
}

export async function listAuditLogs(input: {
  entity?: string;
  action?: string;
  page: number;
  limit: number;
}) {
  const where: Record<string, unknown> = {};
  if (input.entity && input.entity.trim()) where.entity = input.entity.trim();
  if (input.action && input.action.trim()) {
    where.action = { contains: input.action.trim(), mode: 'insensitive' };
  }

  const skip = (input.page - 1) * input.limit;
  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { at: 'desc' },
      skip,
      take: input.limit,
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
      },
    }),
  ]);

  const pagination: PaginationMeta = {
    page: input.page,
    limit: input.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / input.limit)),
  };

  return { items, pagination };
}
