import { NotificationType, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma';
import { sendEmail } from '../utils/email';

type DbClient = PrismaClient | Prisma.TransactionClient;

const subjectByType: Record<NotificationType, string> = {
  due_soon: 'Loan due soon — Alder & Oak Municipal Library',
  overdue: 'Overdue library item notice — Alder & Oak Municipal Library',
  reservation_ready: 'Your reserved book is ready for pickup',
  fine_added: 'Library fine notice — Alder & Oak Municipal Library',
  membership_expiring: 'Library membership renewal notice',
  system: 'Notice from Alder & Oak Municipal Library',
};

export async function createNotification(
  input: {
    userId: string;
    type: NotificationType;
    message: string;
    emailTo?: string;
    sendMail?: boolean;
  },
  db: DbClient = prisma,
) {
  const notification = await db.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      message: input.message,
      read: false,
    },
  });

  if (input.sendMail !== false) {
    let recipientEmail = input.emailTo;
    if (!recipientEmail) {
      const user = await db.user.findUnique({
        where: { id: input.userId },
        select: { email: true },
      });
      recipientEmail = user?.email;
    }

    if (recipientEmail) {
      await sendEmail({
        to: recipientEmail,
        subject: subjectByType[input.type],
        text: input.message,
      }).catch((err) => {
        if (process.env.NODE_ENV !== 'test') {
          console.error('[Notification Email Error]', err);
        }
      });
    }
  }

  return notification;
}

export async function listUserNotifications(userId: string, limit = 30) {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { sentAt: 'desc' },
      take: limit,
    }),
    prisma.notification.count({
      where: { userId, read: false },
    }),
  ]);
  return { items, unreadCount };
}

export async function markNotificationRead(userId: string, notificationId: string) {
  await prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { read: true },
  });
  return { read: true };
}

export async function markAllNotificationsRead(userId: string) {
  await prisma.notification.updateMany({
    where: { userId, read: false },
    data: { read: true },
  });
  return { readAll: true };
}
