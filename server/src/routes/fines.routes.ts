import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { FineReason, FineStatus, UserRole } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import { createManualFine, listFines, payFine, waiveFine } from '../services/fines.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const listFinesQuery = z.object({
  status: z.nativeEnum(FineStatus).optional(),
  userId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const createFineSchema = z.object({
  userId: z.string().uuid('Select a valid member.'),
  loanId: z.string().uuid().optional(),
  amount: z.coerce.number().positive('Fine amount must be greater than zero.').max(10000),
  reason: z.nativeEnum(FineReason),
});

const waiveFineSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Enter a written reason (at least 5 characters) for waiving this fine.')
    .max(500),
});

/**
 * @openapi
 * /fines:
 *   get:
 *     summary: List fines (own fines for members; all fines for staff)
 *     tags: [Fines]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Fines list with unpaid total
 */
router.get(
  '/',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  validate({ query: listFinesQuery }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as unknown as z.infer<typeof listFinesQuery>;
      const result = await listFines(req.user!, query);
      sendSuccess(
        res,
        { items: result.items, unpaidTotal: result.unpaidTotal },
        200,
        result.pagination,
      );
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: createFineSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const fine = await createManualFine(req.user!.id, req.body);
      sendSuccess(res, fine, 201);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /fines/{id}/pay:
 *   post:
 *     summary: Record cash/desk payment for an unpaid fine (Librarian, Admin)
 *     tags: [Fines]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Fine marked paid
 */
router.post(
  '/:id/pay',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const fine = await payFine(req.user!.id, String(req.params.id));
      sendSuccess(res, fine, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /fines/{id}/waive:
 *   post:
 *     summary: Waive an unpaid fine with a mandatory written reason (Librarian, Admin)
 *     tags: [Fines]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Fine waived
 */
router.post(
  '/:id/waive',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: waiveFineSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const fine = await waiveFine(req.user!.id, String(req.params.id), req.body.reason);
      sendSuccess(res, fine, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
