import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma';

type DbClient = PrismaClient | Prisma.TransactionClient;

export async function recordAuditLog(
  input: {
    actorId: string;
    action: string;
    entity: string;
    entityId: string;
    details?: Prisma.InputJsonValue;
  },
  db: DbClient = prisma,
): Promise<void> {
  await db.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      details: input.details ?? Prisma.JsonNull,
    },
  });
}
