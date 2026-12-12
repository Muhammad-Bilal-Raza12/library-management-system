import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import {
  getDashboardStats,
  reportActiveMembers,
  reportFinesCollected,
  reportInventoryStatus,
  reportMostBorrowed,
  reportOverdueList,
  rowsToCsv,
} from '../services/reports.service';
import { sendSuccess } from '../utils/response';

const router = Router();

router.get(
  '/dashboard',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const stats = await getDashboardStats(req.user!);
      sendSuccess(res, stats, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /reports/most-borrowed:
 *   get:
 *     summary: Most borrowed titles report (supports ?format=csv)
 *     tags: [Reports]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Report data or CSV file
 */
router.get(
  '/most-borrowed',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await reportMostBorrowed();
      if (req.query.format === 'csv') {
        const csv = rowsToCsv(
          ['ISBN', 'Title', 'Authors', 'Category', 'Borrow Count'],
          data.map((r) => [r.isbn, r.title, r.authors, r.category, r.borrowCount]),
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="most-borrowed.csv"');
        return res.status(200).send(csv);
      }
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/overdue',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await reportOverdueList();
      if (req.query.format === 'csv') {
        const csv = rowsToCsv(
          ['Member No', 'Member Name', 'Email', 'Phone', 'Book Title', 'Barcode', 'Due Date', 'Overdue Days', 'Unpaid Fine'],
          data.map((r) => [
            r.memberNo,
            r.memberName,
            r.memberEmail,
            r.phone,
            r.bookTitle,
            r.barcode,
            r.dueAt,
            r.overdueDays,
            r.unpaidFine.toFixed(2),
          ]),
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="overdue-loans.csv"');
        return res.status(200).send(csv);
      }
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/active-members',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await reportActiveMembers();
      if (req.query.format === 'csv') {
        const csv = rowsToCsv(
          ['Member No', 'Name', 'Email', 'Status', 'Expiry', 'Active Loans', 'Total Loans', 'Unpaid Fines'],
          data.map((r) => [
            r.memberNo,
            r.name,
            r.email,
            r.status,
            r.membershipExpiry,
            r.activeLoans,
            r.totalLoans,
            r.unpaidFines.toFixed(2),
          ]),
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="active-members.csv"');
        return res.status(200).send(csv);
      }
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/fines-collected',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await reportFinesCollected();
      if (req.query.format === 'csv') {
        const csv = rowsToCsv(
          ['Member No', 'Member Name', 'Book Title', 'Reason', 'Status', 'Amount', 'Created At', 'Paid At', 'Waive Reason'],
          data.rows.map((r) => [
            r.memberNo,
            r.memberName,
            r.bookTitle,
            r.reason,
            r.status,
            r.amount.toFixed(2),
            r.createdAt,
            r.paidAt,
            r.waiveReason,
          ]),
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="fines-report.csv"');
        return res.status(200).send(csv);
      }
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/inventory',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await reportInventoryStatus();
      if (req.query.format === 'csv') {
        const csv = rowsToCsv(
          ['Copy Status', 'Count'],
          data.byStatus.map((r) => [r.status, r.count]),
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="inventory-status.csv"');
        return res.status(200).send(csv);
      }
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
