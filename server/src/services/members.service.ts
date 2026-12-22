import crypto from 'crypto';
import argon2 from 'argon2';
import { FineStatus, UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, PaginationMeta } from '../utils/response';
import { recordAuditLog } from './audit.service';

export async function listMembers(input: {
  q?: string;
  status?: UserStatus;
  page: number;
  limit: number;
}) {
  const where: Record<string, unknown> = { role: UserRole.member };
  if (input.status) where.status = input.status;
  if (input.q && input.q.trim()) {
    const term = input.q.trim();
    where.OR = [
      { name: { contains: term, mode: 'insensitive' } },
      { email: { contains: term, mode: 'insensitive' } },
      { memberProfile: { memberNo: { contains: term, mode: 'insensitive' } } },
    ];
  }

  const skip = (input.page - 1) * input.limit;
  const [total, members] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: input.limit,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        memberProfile: true,
        _count: {
          select: {
            loans: { where: { returnedAt: null } },
          },
        },
        fines: {
          where: { status: FineStatus.unpaid },
          select: { amount: true },
        },
      },
    }),
  ]);

  const pagination: PaginationMeta = {
    page: input.page,
    limit: input.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / input.limit)),
  };

  return {
    items: members.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      status: m.status,
      createdAt: m.createdAt,
      memberProfile: m.memberProfile,
      activeLoansCount: m._count.loans,
      unpaidFinesTotal: m.fines.reduce((sum, f) => sum + Number(f.amount), 0),
    })),
    pagination,
  };
}

export async function createMemberByStaff(
  actorId: string,
  input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    address?: string;
    membershipExpiry?: string;
  },
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email address already exists.');
  }

  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const year = new Date().getFullYear();
  const memberNo = `MEM-${year}-${crypto.randomInt(100000, 999999)}`;
  const expiry = input.membershipExpiry
    ? new Date(input.membershipExpiry)
    : new Date(new Date().setFullYear(new Date().getFullYear() + 1));

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name.trim(),
        email: normalizedEmail,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: UserRole.member,
        status: UserStatus.active,
        memberProfile: {
          create: {
            memberNo,
            phone: input.phone?.trim() || null,
            address: input.address?.trim() || null,
            membershipExpiry: expiry,
          },
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        memberProfile: true,
      },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'MEMBER_CREATED',
        entity: 'user',
        entityId: user.id,
        details: { email: user.email, memberNo },
      },
      tx,
    );
    return user;
  });

  return created;
}

export async function updateMemberByStaff(
  actorId: string,
  memberId: string,
  input: {
    name?: string;
    status?: UserStatus;
    phone?: string | null;
    address?: string | null;
    membershipExpiry?: string;
  },
) {
  const existing = await prisma.user.findUnique({
    where: { id: memberId },
    include: { memberProfile: true },
  });
  if (!existing || existing.role !== UserRole.member) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'The requested member account could not be found.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: memberId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(existing.memberProfile &&
        (input.phone !== undefined ||
          input.address !== undefined ||
          input.membershipExpiry !== undefined)
          ? {
              memberProfile: {
                update: {
                  ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
                  ...(input.address !== undefined
                    ? { address: input.address?.trim() || null }
                    : {}),
                  ...(input.membershipExpiry !== undefined
                    ? { membershipExpiry: new Date(input.membershipExpiry) }
                    : {}),
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        memberProfile: true,
      },
    });

    await recordAuditLog(
      {
        actorId,
        action: input.status === UserStatus.suspended ? 'MEMBER_SUSPENDED' : 'MEMBER_UPDATED',
        entity: 'user',
        entityId: memberId,
        details: input,
      },
      tx,
    );

    return user;
  });

  return updated;
}
