import { NotificationType, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma';
import { buildBrandedEmailHtml, sendEmail } from '../utils/email';
import { env } from '../config/env';

type DbClient = PrismaClient | Prisma.TransactionClient;

const subjectByType: Record<NotificationType, string> = {
  due_soon: 'Loan due soon — Alder & Oak Library',
  overdue: 'Overdue library item notice — Alder & Oak Library',
  reservation_ready: 'Your reserved book is ready for pickup — Alder & Oak Library',
  fine_added: 'Library fine notice — Alder & Oak Library',
  membership_expiring: 'Library membership renewal notice',
  system: 'Notice from Alder & Oak Library',
};

const headingByType: Record<NotificationType, string> = {
  due_soon: 'Reminder: book due soon',
  overdue: 'Overdue library item',
  reservation_ready: 'Your reserved book is ready',
  fine_added: 'Overdue fine notice',
  membership_expiring: 'Library membership notice',
  system: 'Notice from the library',
};

export async function createNotification(
  input: {
    userId: string;
    type: NotificationType;
    message: string;
    emailTo?: string;
    ctaLabel?: string;
    ctaUrl?: string;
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
      const ctaUrl =
        input.ctaUrl ??
        (input.type === NotificationType.reservation_ready
          ? `${env.APP_URL}/my-books?tab=reservations`
          : `${env.APP_URL}/my-books`);
      const ctaLabel =
        input.ctaLabel ??
        (input.type === NotificationType.reservation_ready
          ? 'View my reservation'
          : 'Open My Books');

      const html = buildBrandedEmailHtml({
        heading: headingByType[input.type],
        bodyLines: [input.message],
        ctaLabel,
        ctaUrl,
        footerNote: 'Alder & Oak Municipal Library — Automated circulation notice.',
      });

      await sendEmail({
        to: recipientEmail,
        subject: subjectByType[input.type],
        text: `${input.message}\n\n${ctaLabel}: ${ctaUrl}`,
        html,
      }).catch((err) => {
        console.error('[Notification Email Error]', err);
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
