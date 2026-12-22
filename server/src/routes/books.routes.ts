import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { CopyStatus, UserRole } from '@prisma/client';
import { authenticate, optionalAuthenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import {
  addCopy,
  archiveBook,
  createBook,
  getBookDetail,
  getCatalogMeta,
  listBooks,
  suggestBooks,
  updateBook,
  updateCopy,
} from '../services/catalog.service';
import { borrowBook } from '../services/circulation.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const listBooksQuerySchema = z.object({
  q: z.string().max(200).optional(),
  category: z.string().max(120).optional(),
  available: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  language: z.string().max(60).optional(),
  yearFrom: z.coerce.number().int().min(1000).max(2100).optional(),
  yearTo: z.coerce.number().int().min(1000).max(2100).optional(),
  sort: z
    .enum(['featured', 'title_asc', 'title_desc', 'year_desc', 'year_asc', 'newest'])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  includeArchived: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  excludeMature: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

const createBookSchema = z.object({
  isbn: z.string().trim().min(10, 'ISBN must be at least 10 characters.').max(20),
  title: z.string().trim().min(1, 'Title is required.').max(300),
  subtitle: z.string().trim().max(300).nullable().optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  publisher: z.string().trim().max(200).nullable().optional(),
  year: z.coerce.number().int().min(100).max(2100).nullable().optional(),
  language: z.string().trim().min(2).max(60).default('English'),
  coverUrl: z.string().trim().url('Cover URL must be a valid URL.').nullable().optional(),
  categoryId: z.string().uuid('Select a valid category.'),
  replacementPrice: z.coerce.number().min(0).max(10000).nullable().optional(),
  authors: z.array(z.string().trim().min(1)).min(1, 'Enter at least one author.'),
});

const updateBookSchema = createBookSchema.partial().extend({
  archived: z.boolean().optional(),
});

const createCopySchema = z.object({
  barcode: z.string().trim().min(3, 'Barcode must be at least 3 characters.').max(64),
  shelfLocation: z.string().trim().min(1, 'Shelf location is required.').max(100),
  condition: z.string().trim().max(40).optional(),
  status: z.nativeEnum(CopyStatus).optional(),
});

const updateCopySchema = z.object({
  shelfLocation: z.string().trim().min(1).max(100).optional(),
  condition: z.string().trim().max(40).optional(),
  status: z.nativeEnum(CopyStatus).optional(),
});

/**
 * @openapi
 * /books/meta:
 *   get:
 *     summary: Get catalog categories and available languages for filters
 *     tags: [Catalog]
 *     responses:
 *       200:
 *         description: Filter metadata
 */
const suggestBooksQuerySchema = z.object({
  q: z.string().max(200).default(''),
  limit: z.coerce.number().int().min(1).max(8).default(8),
});

router.get(
  '/suggest',
  validate({ query: suggestBooksQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as unknown as z.infer<typeof suggestBooksQuerySchema>;
      const items = await suggestBooks(query.q, query.limit);
      sendSuccess(res, items, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.get('/meta', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const meta = await getCatalogMeta();
    sendSuccess(res, meta, 200);
  } catch (err) {
    next(err);
  }
});

/**
 * @openapi
 * /books:
 *   get:
 *     summary: Search, filter, sort, and paginate the library catalog
 *     tags: [Catalog]
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *       - in: query
 *         name: category
 *         schema: { type: string }
 *       - in: query
 *         name: available
 *         schema: { type: boolean }
 *       - in: query
 *         name: language
 *         schema: { type: string }
 *       - in: query
 *         name: yearFrom
 *         schema: { type: integer }
 *       - in: query
 *         name: yearTo
 *         schema: { type: integer }
 *       - in: query
 *         name: sort
 *         schema: { type: string, enum: [title_asc, title_desc, year_desc, year_asc, newest] }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: Paginated list of catalog titles with availability counts
 */
router.get(
  '/',
  optionalAuthenticate,
  validate({ query: listBooksQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as unknown as z.infer<typeof listBooksQuerySchema>;
      const isStaff =
        req.user?.role === UserRole.librarian || req.user?.role === UserRole.admin;
      const result = await listBooks({
        ...query,
        includeArchived: isStaff ? query.includeArchived : false,
        currentUserId: req.user?.id,
      });
      sendSuccess(res, result.items, 200, result.pagination);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /books/{id}:
 *   get:
 *     summary: Get full book details and every physical copy with its status
 *     tags: [Catalog]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Book details with physical copies
 *       404:
 *         description: Book not found
 */
router.get(
  '/:id',
  optionalAuthenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const detail = await getBookDetail(String(req.params.id), req.user?.id);
      sendSuccess(res, detail, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/:id/borrow',
  authenticate,
  authorize(UserRole.member, UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const loan = await borrowBook(req.user!, String(req.params.id));
      sendSuccess(res, loan, 201);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /books:
 *   post:
 *     summary: Add a new book title to the catalog (Librarian, Admin)
 *     tags: [Catalog]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Book created
 */
router.post(
  '/',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: createBookSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const book = await createBook(req.user!.id, req.body);
      sendSuccess(res, book, 201);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /books/{id}:
 *   put:
 *     summary: Update an existing book title (Librarian, Admin)
 *     tags: [Catalog]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Book updated
 */
router.put(
  '/:id',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: updateBookSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const book = await updateBook(req.user!.id, String(req.params.id), req.body);
      sendSuccess(res, book, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /books/{id}:
 *   delete:
 *     summary: Archive a book title (preserves borrowing history)
 *     tags: [Catalog]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Book archived
 */
router.delete(
  '/:id',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await archiveBook(req.user!.id, String(req.params.id));
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /books/{id}/copies:
 *   post:
 *     summary: Add a physical copy with barcode and shelf location (Librarian, Admin)
 *     tags: [Catalog]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       201:
 *         description: Copy added
 */
router.post(
  '/:id/copies',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: createCopySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const copy = await addCopy(req.user!.id, String(req.params.id), req.body);
      sendSuccess(res, copy, 201);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /books/{id}/copies/{copyId}:
 *   put:
 *     summary: Update a physical copy's shelf location, condition, or status (Librarian, Admin)
 *     tags: [Catalog]
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Copy updated
 */
router.put(
  '/:id/copies/:copyId',
  authenticate,
  authorize(UserRole.librarian, UserRole.admin),
  validate({ body: updateCopySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const copy = await updateCopy(req.user!.id, String(req.params.id), String(req.params.copyId), req.body);
      sendSuccess(res, copy, 200);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
