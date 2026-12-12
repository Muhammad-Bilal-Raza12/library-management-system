import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import { getUserProfile, updateUserProfile } from '../services/auth.service';
import { listMyLoans } from '../services/circulation.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  address: z.string().trim().max(250).nullable().optional(),
});

/**
 * @openapi
 * /me:
 *   get:
 *     summary: Get the authenticated user's profile
 *     tags: [Profile]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Current user profile
 *       401:
 *         description: Not authenticated
 */
router.get(
  '/',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await getUserProfile(req.user!.id);
      sendSuccess(res, profile, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /me:
 *   put:
 *     summary: Update the authenticated user's profile
 *     tags: [Profile]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Updated profile
 */
router.put(
  '/',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  validate({ body: updateProfileSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await updateUserProfile(req.user!.id, req.body);
      sendSuccess(res, updated, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /me/loans:
 *   get:
 *     summary: Get the authenticated member's current and past loans
 *     tags: [Circulation]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Active and historical loans
 */
router.get(
  '/loans',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const loans = await listMyLoans(req.user!.id);
      sendSuccess(res, loans, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
