import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import {
  createCategory,
  deleteCategory,
  getCatalogMeta,
  updateCategory,
} from '../services/catalog.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required.').max(100),
  parentId: z.string().uuid().nullable().optional(),
});

/**
 * @openapi
 * /categories:
 *   get:
 *     summary: List all categories with book counts
 *     tags: [Categories]
 *     responses:
 *       200:
 *         description: List of categories
 */
router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const meta = await getCatalogMeta();
    sendSuccess(res, meta.categories, 200);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  authenticate,
  authorize(UserRole.admin),
  validate({ body: categorySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const cat = await createCategory(req.user!.id, req.body);
      sendSuccess(res, cat, 201);
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  '/:id',
  authenticate,
  authorize(UserRole.admin),
  validate({ body: categorySchema.partial() }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const cat = await updateCategory(req.user!.id, String(req.params.id), req.body);
      sendSuccess(res, cat, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/:id',
  authenticate,
  authorize(UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await deleteCategory(req.user!.id, String(req.params.id));
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
