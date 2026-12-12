import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notifications.service';
import { sendSuccess } from '../utils/response';

const router = Router();

router.get(
  '/',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await listUserNotifications(req.user!.id);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/read-all',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await markAllNotificationsRead(req.user!.id);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/:id/read',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await markNotificationRead(req.user!.id, String(req.params.id));
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
