import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import { issueLoan, listStaffLoans, renewLoan, returnLoan } from '../services/circulation.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const issueSchema = z
  .object({
    memberNo: z.string().trim().min(1).optional(),
    userId: z.string().uuid().optional(),
    barcode: z.string().trim().min(1).optional(),
    copyId: z.string().uuid().optional(),
  })
  .refine((d) => Boolean(d.memberNo || d.userId), {
    message: 'Enter a member number or select a member.',
    path: ['memberNo'],
  })
  .refine((d) => Boolean(d.barcode || d.copyId), {
    message: 'Scan or enter a copy barcode.',
    path: ['barcode'],
  });

const returnByBarcodeSchema = z.object({
  barcode: z.string().trim().min(1, 'Scan or enter the copy barcode.'),
  condition: z.string().trim().max(40).optional(),
});

const listLoansQuerySchema = z.object({
  status: z.enum(['open', 'overdue', 'returned']).optional(),
  q: z.string().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

/**
 * @openapi
 * /loans:
 *   get:
 *     summary: List circulation loans (Librarian, Admin)
 *     tags: [Circulation]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Paginated loans
 */
router.get(
  '/',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ query: listLoansQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as unknown as z.infer<typeof listLoansQuerySchema>;
      const result = await listStaffLoans(query);
      sendSuccess(res, result.items, 200, result.pagination);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /loans:
 *   post:
 *     summary: Issue a physical copy to a member (Librarian, Admin)
 *     tags: [Circulation]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Loan created and receipt returned
 *       409:
 *         description: Eligibility rule blocked issue (exact reason returned)
 */
router.post(
  '/',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: issueSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const loan = await issueLoan(req.user!.id, req.body);
      sendSuccess(res, loan, 201);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /loans/return-by-barcode:
 *   post:
 *     summary: Return an open loan by scanning the copy barcode (Librarian, Admin)
 *     tags: [Circulation]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Copy returned, fine calculated if overdue, hold assigned if queued
 */
router.post(
  '/return-by-barcode',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: returnByBarcodeSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await returnLoan(req.user!, {
        barcode: req.body.barcode,
        condition: req.body.condition,
      });
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /loans/{id}/return:
 *   post:
 *     summary: Return an open loan by loan ID (Member for own loan, or Librarian/Admin)
 *     tags: [Circulation]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Copy returned
 */
router.post(
  '/:id/return',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await returnLoan(req.user!, {
        loanId: String(req.params.id),
        condition: typeof req.body?.condition === 'string' ? req.body.condition : undefined,
      });
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /loans/{id}/renew:
 *   post:
 *     summary: Renew an active loan (Member for own loan, or Librarian/Admin)
 *     tags: [Circulation]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Loan renewed
 *       409:
 *         description: Renewal blocked (overdue, limit reached, or waiting queue)
 */
router.post(
  '/:id/renew',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await renewLoan(req.user!, String(req.params.id));
      sendSuccess(res, updated, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
