import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import {
  cancelReservation,
  createReservation,
  listReservations,
} from '../services/reservations.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const createReservationSchema = z.object({
  bookId: z.string().uuid('Select a valid book title.'),
});

/**
 * @openapi
 * /reservations:
 *   get:
 *     summary: List active and past reservations (own for members; pass ?all=true for staff)
 *     tags: [Reservations]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Reservations with live queue position
 */
router.get(
  '/',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const allForStaff = req.query.all === 'true';
      const items = await listReservations(req.user!, allForStaff);
      sendSuccess(res, items, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /reservations:
 *   post:
 *     summary: Reserve a title when no physical copies are available
 *     tags: [Reservations]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Joined reservation queue
 *       409:
 *         description: Copies are available or already reserved
 */
router.post(
  '/',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  validate({ body: createReservationSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reservation = await createReservation(req.user!.id, req.body.bookId);
      sendSuccess(res, reservation, 201);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /reservations/{id}:
 *   delete:
 *     summary: Cancel a reservation (auto-passes ready hold to next member in queue)
 *     tags: [Reservations]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Reservation cancelled
 */
router.delete(
  '/:id',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await cancelReservation(req.user!, String(req.params.id));
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
