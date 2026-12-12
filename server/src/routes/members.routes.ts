import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserRole, UserStatus } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import {
  createMemberByStaff,
  listMembers,
  updateMemberByStaff,
} from '../services/members.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const listMembersQuery = z.object({
  q: z.string().max(120).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

const createMemberSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(250).optional(),
  membershipExpiry: z.string().datetime().optional(),
});

const updateMemberSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  address: z.string().trim().max(250).nullable().optional(),
  membershipExpiry: z.string().datetime().optional(),
});

/**
 * @openapi
 * /members:
 *   get:
 *     summary: Search and list library members (Librarian, Admin)
 *     tags: [Members]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Paginated list of members
 */
router.get(
  '/',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ query: listMembersQuery }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as unknown as z.infer<typeof listMembersQuery>;
      const result = await listMembers(query);
      sendSuccess(res, result.items, 200, result.pagination);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: createMemberSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const member = await createMemberByStaff(req.user!.id, req.body);
      sendSuccess(res, member, 201);
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  '/:id',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: updateMemberSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const member = await updateMemberByStaff(req.user!.id, String(req.params.id), req.body);
      sendSuccess(res, member, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
