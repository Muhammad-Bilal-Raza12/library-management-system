import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserRole, UserStatus } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import { getLibrarySettings, updateLibrarySettings } from '../services/settings.service';
import {
  createStaffAccount,
  listAuditLogs,
  listStaffAccounts,
  updateStaffAccount,
} from '../services/admin.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const updateSettingsSchema = z.object({
  loan_days: z.coerce.number().int().min(1).max(180).optional(),
  max_loans: z.coerce.number().int().min(1).max(50).optional(),
  max_renewals: z.coerce.number().int().min(0).max(10).optional(),
  fine_per_day: z.coerce.number().min(0).max(100).optional(),
  hold_days: z.coerce.number().int().min(1).max(30).optional(),
  max_unpaid_fines: z.coerce.number().min(0).max(1000).optional(),
  due_soon_days: z.coerce.number().int().min(1).max(14).optional(),
  holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.')).optional(),
});

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  role: z.enum(['librarian', 'admin']),
});

const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['librarian', 'admin']).optional(),
  status: z.nativeEnum(UserStatus).optional(),
});

const auditQuerySchema = z.object({
  entity: z.string().max(60).optional(),
  action: z.string().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

/**
 * @openapi
 * /settings:
 *   get:
 *     summary: Get configurable library settings
 *     tags: [Admin]
 *     responses:
 *       200:
 *         description: Current library rules
 */
router.get('/settings', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await getLibrarySettings();
    sendSuccess(res, settings, 200);
  } catch (err) {
    next(err);
  }
});

/**
 * @openapi
 * /settings:
 *   put:
 *     summary: Update configurable library settings (Admin only)
 *     tags: [Admin]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Settings updated and logged to audit_logs
 */
router.put(
  '/settings',
  authenticate,
  authorize(UserRole.admin),
  validate({ body: updateSettingsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await updateLibrarySettings(req.user!.id, req.body);
      sendSuccess(res, updated, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /audit-logs:
 *   get:
 *     summary: View paginated staff and admin audit log (Admin only)
 *     tags: [Admin]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Audit log entries
 */
router.get(
  '/audit-logs',
  authenticate,
  authorize(UserRole.admin),
  validate({ query: auditQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as unknown as z.infer<typeof auditQuerySchema>;
      const result = await listAuditLogs(query);
      sendSuccess(res, result.items, 200, result.pagination);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/staff',
  authenticate,
  authorize(UserRole.admin),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = await listStaffAccounts();
      sendSuccess(res, staff, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/staff',
  authenticate,
  authorize(UserRole.admin),
  validate({ body: createStaffSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const created = await createStaffAccount(req.user!.id, req.body);
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  '/staff/:id',
  authenticate,
  authorize(UserRole.admin),
  validate({ body: updateStaffSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await updateStaffAccount(req.user!.id, String(req.params.id), req.body);
      sendSuccess(res, updated, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
