import { CopyStatus, Prisma, ReservationStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, PaginationMeta } from '../utils/response';
import { recordAuditLog } from './audit.service';
import { getLibrarySettings } from './settings.service';

export interface CatalogQueryInput {
  q?: string;
  category?: string;
  available?: boolean;
  language?: string;
  yearFrom?: number;
  yearTo?: number;
  sort?: 'featured' | 'title_asc' | 'title_desc' | 'year_desc' | 'year_asc' | 'newest';
  page: number;
  limit: number;
  includeArchived?: boolean;
  excludeMature?: boolean;
  currentUserId?: string;
}

export async function listBooks(input: CatalogQueryInput) {
  const {
    q,
    category,
    available,
    language,
    yearFrom,
    yearTo,
    sort = 'featured',
    page,
    limit,
  } = input;

  const where: Prisma.BookWhereInput = {
    ...(input.includeArchived ? {} : { archived: false }),
    ...(input.excludeMature ? { mature: false } : {}),
  };

  if (q && q.trim().length > 0) {
    const term = q.trim();
    const compactIsbn = term.toUpperCase().replace(/[^0-9X]/g, '');
    const searchOr: Prisma.BookWhereInput[] = [
      { title: { contains: term, mode: 'insensitive' } },
      { subtitle: { contains: term, mode: 'insensitive' } },
      { isbn: { contains: term, mode: 'insensitive' } },
      { isbn10: { contains: term, mode: 'insensitive' } },
      { publisher: { contains: term, mode: 'insensitive' } },
      { genres: { contains: term, mode: 'insensitive' } },
      { category: { name: { contains: term, mode: 'insensitive' } } },
      { category: { parent: { name: { contains: term, mode: 'insensitive' } } } },
      {
        bookAuthors: {
          some: {
            author: { name: { contains: term, mode: 'insensitive' } },
          },
        },
      },
    ];
    if (compactIsbn.length >= 2 && compactIsbn !== term.toUpperCase()) {
      searchOr.push({ isbn: { contains: compactIsbn, mode: 'insensitive' } });
      searchOr.push({ isbn10: { contains: compactIsbn, mode: 'insensitive' } });
    }
    where.OR = searchOr;
  }

  if (category && category.trim().length > 0) {
    const cat = category.trim();
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      {
        OR: [
          { categoryId: cat },
          { category: { name: { equals: cat, mode: 'insensitive' } } },
          { category: { parent: { name: { equals: cat, mode: 'insensitive' } } } },
        ],
      },
    ];
  }

  if (language && language.trim().length > 0) {
    where.language = { equals: language.trim(), mode: 'insensitive' };
  }

  if (yearFrom !== undefined || yearTo !== undefined) {
    where.year = {
      ...(yearFrom !== undefined ? { gte: yearFrom } : {}),
      ...(yearTo !== undefined ? { lte: yearTo } : {}),
    };
  }

  if (available === true) {
    where.copies = {
      some: { status: CopyStatus.available },
    };
  } else if (available === false) {
    where.copies = {
      none: { status: CopyStatus.available },
    };
  }

  // Always push 18+ (mature) books to the end of EVERY sort order and filter
  let orderBy: Prisma.BookOrderByWithRelationInput[] = [
    { mature: 'asc' },
    { qualityScore: 'desc' },
    { title: 'asc' },
  ];
  if (sort === 'title_asc') orderBy = [{ mature: 'asc' }, { title: 'asc' }];
  else if (sort === 'title_desc') orderBy = [{ mature: 'asc' }, { title: 'desc' }];
  else if (sort === 'year_desc')
    orderBy = [{ mature: 'asc' }, { year: 'desc' }, { qualityScore: 'desc' }];
  else if (sort === 'year_asc')
    orderBy = [{ mature: 'asc' }, { year: 'asc' }, { qualityScore: 'desc' }];
  else if (sort === 'newest')
    orderBy = [{ mature: 'asc' }, { createdAt: 'desc' }, { qualityScore: 'desc' }];

  const skip = (page - 1) * limit;

  const [total, books] = await Promise.all([
    prisma.book.count({ where }),
    prisma.book.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: {
        category: { select: { id: true, name: true, parentId: true } },
        bookAuthors: {
          include: { author: { select: { id: true, name: true } } },
        },
        copies: {
          select: {
            id: true,
            status: true,
            shelfLocation: true,
            loans: {
              where: { returnedAt: null },
              select: { dueAt: true },
              take: 1,
            },
          },
        },
        _count: {
          select: {
            reservations: {
              where: { status: { in: [ReservationStatus.waiting, ReservationStatus.ready] } },
            },
          },
        },
      },
    }),
  ]);

  const bookIds = books.map((b) => b.id);
  const myLoanByBookId = new Map<string, string>();
  const myReservationByBookId = new Map<string, { id: string; status: ReservationStatus }>();

  if (input.currentUserId && bookIds.length > 0) {
    const [myLoans, myReservations] = await Promise.all([
      prisma.loan.findMany({
        where: {
          userId: input.currentUserId,
          returnedAt: null,
          copy: { bookId: { in: bookIds } },
        },
        select: { id: true, copy: { select: { bookId: true } } },
      }),
      prisma.reservation.findMany({
        where: {
          userId: input.currentUserId,
          bookId: { in: bookIds },
          status: { in: [ReservationStatus.waiting, ReservationStatus.ready] },
        },
        select: { id: true, bookId: true, status: true },
      }),
    ]);

    for (const loan of myLoans) {
      myLoanByBookId.set(loan.copy.bookId, loan.id);
    }
    for (const res of myReservations) {
      myReservationByBookId.set(res.bookId, { id: res.id, status: res.status });
    }
  }

  const items = books.map((book) => {
    const activeCopies = book.copies.filter((c) => c.status !== CopyStatus.withdrawn);
    const availableCount = activeCopies.filter((c) => c.status === CopyStatus.available).length;
    const onLoanDueDates = activeCopies
      .flatMap((c) => c.loans.map((l) => l.dueAt))
      .sort((a, b) => a.getTime() - b.getTime());

    return {
      id: book.id,
      isbn: book.isbn,
      isbn10: book.isbn10,
      title: book.title,
      subtitle: book.subtitle,
      publisher: book.publisher,
      year: book.year,
      language: book.language,
      coverUrl: book.coverUrl,
      genres: book.genres,
      averageRating: book.averageRating,
      ratingsCount: book.ratingsCount,
      hasProperCover: book.hasProperCover,
      mature: book.mature,
      archived: book.archived,
      category: book.category,
      authors: book.bookAuthors.map((ba) => ba.author),
      shelfLocation: activeCopies[0]?.shelfLocation ?? null,
      totalCopies: activeCopies.length,
      availableCopies: availableCount,
      earliestReturnDate: availableCount === 0 ? (onLoanDueDates[0] ?? null) : null,
      activeReservationsCount: book._count.reservations,
      myActiveLoanId: myLoanByBookId.get(book.id) ?? null,
      myReservation: myReservationByBookId.get(book.id) ?? null,
    };
  });

  const pagination: PaginationMeta = {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };

  return { items, pagination };
}

export async function suggestBooks(rawQuery: string, limit = 8) {
  const term = rawQuery.trim();
  if (term.length < 2) {
    return [];
  }

  const safeLimit = Math.min(Math.max(1, limit), 8);
  const compactIsbn = term.toUpperCase().replace(/[^0-9X]/g, '');

  const orClauses: Prisma.BookWhereInput[] = [
    { title: { contains: term, mode: 'insensitive' } },
    { isbn: { contains: term, mode: 'insensitive' } },
    { isbn10: { contains: term, mode: 'insensitive' } },
    { genres: { contains: term, mode: 'insensitive' } },
    { category: { name: { contains: term, mode: 'insensitive' } } },
    {
      bookAuthors: {
        some: {
          author: { name: { contains: term, mode: 'insensitive' } },
        },
      },
    },
  ];
  if (compactIsbn.length >= 2 && compactIsbn !== term.toUpperCase()) {
    orClauses.push({ isbn: { contains: compactIsbn, mode: 'insensitive' } });
    orClauses.push({ isbn10: { contains: compactIsbn, mode: 'insensitive' } });
  }

  const candidates = await prisma.book.findMany({
    where: {
      archived: false,
      OR: orClauses,
    },
    take: safeLimit * 5,
    orderBy: [{ mature: 'asc' }, { qualityScore: 'desc' }, { title: 'asc' }],
    select: {
      id: true,
      isbn: true,
      isbn10: true,
      title: true,
      year: true,
      coverUrl: true,
      mature: true,
      qualityScore: true,
      category: { select: { name: true } },
      bookAuthors: { include: { author: { select: { name: true } } } },
      copies: { select: { status: true } },
    },
  });

  const lower = term.toLowerCase();
  const score = (b: (typeof candidates)[number]): number => {
    const t = b.title.toLowerCase();
    if (t === lower) return 0;
    if (b.isbn.toUpperCase() === compactIsbn || b.isbn10?.toUpperCase() === compactIsbn) return 1;
    if (t.startsWith(lower)) return 2;
    if (b.bookAuthors.some((ba) => ba.author.name.toLowerCase().startsWith(lower))) return 3;
    if (t.includes(lower)) return 4;
    if (b.bookAuthors.some((ba) => ba.author.name.toLowerCase().includes(lower))) return 5;
    if (b.category.name.toLowerCase().includes(lower)) return 6;
    return 7;
  };

  return candidates
    .sort(
      (a, b) =>
        Number(a.mature) - Number(b.mature) ||
        score(a) - score(b) ||
        b.qualityScore - a.qualityScore ||
        a.title.localeCompare(b.title),
    )
    .slice(0, safeLimit)
    .map((b) => {
      const activeCopies = b.copies.filter((c) => c.status !== CopyStatus.withdrawn);
      const availableCopies = activeCopies.filter((c) => c.status === CopyStatus.available).length;
      return {
        id: b.id,
        isbn: b.isbn,
        title: b.title,
        year: b.year,
        coverUrl: b.coverUrl,
        mature: b.mature,
        category: b.category.name,
        authors: b.bookAuthors.map((ba) => ba.author.name),
        totalCopies: activeCopies.length,
        availableCopies,
      };
    });
}

export async function getCatalogMeta() {
  const [categories, languagesRaw] = await Promise.all([
    prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: {
        parent: { select: { id: true, name: true } },
        _count: { select: { books: { where: { archived: false } } } },
      },
    }),
    prisma.book.findMany({
      where: { archived: false },
      distinct: ['language'],
      select: { language: true },
      orderBy: { language: 'asc' },
    }),
  ]);

  return {
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      parentId: c.parentId,
      parentName: c.parent?.name ?? null,
      bookCount: c._count.books,
    })),
    languages: languagesRaw.map((l) => l.language),
  };
}

export async function getBookDetail(bookId: string, currentUserId?: string) {
  const [book, settings, myActiveLoan] = await Promise.all([
    prisma.book.findUnique({
      where: { id: bookId },
      include: {
        category: {
          select: { id: true, name: true, parent: { select: { id: true, name: true } } },
        },
        bookAuthors: {
          include: { author: { select: { id: true, name: true } } },
        },
        copies: {
          orderBy: { barcode: 'asc' },
          include: {
            loans: {
              where: { returnedAt: null },
              select: { id: true, dueAt: true, issuedAt: true },
              take: 1,
            },
          },
        },
        reservations: {
          where: { status: { in: [ReservationStatus.waiting, ReservationStatus.ready] } },
          orderBy: { createdAt: 'asc' },
          select: { id: true, userId: true, status: true, createdAt: true, expiresAt: true },
        },
      },
    }),
    getLibrarySettings(),
    currentUserId
      ? prisma.loan.findFirst({
          where: { userId: currentUserId, returnedAt: null, copy: { bookId } },
          select: { id: true, issuedAt: true, dueAt: true, renewCount: true },
        })
      : Promise.resolve(null),
  ]);

  if (!book) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'The requested book could not be found.');
  }

  const activeCopies = book.copies.filter((c) => c.status !== CopyStatus.withdrawn);
  const availableCopies = activeCopies.filter((c) => c.status === CopyStatus.available).length;
  const openDueDates = activeCopies
    .flatMap((c) => c.loans.map((l) => l.dueAt))
    .sort((a, b) => a.getTime() - b.getTime());

  const waitingQueue = book.reservations.filter((r) => r.status === ReservationStatus.waiting);
  const myReservation = currentUserId
    ? book.reservations.find((r) => r.userId === currentUserId) ?? null
    : null;
  const myQueuePosition =
    myReservation && myReservation.status === ReservationStatus.waiting
      ? waitingQueue.findIndex((r) => r.id === myReservation.id) + 1
      : null;

  return {
    id: book.id,
    isbn: book.isbn,
    isbn10: book.isbn10,
    title: book.title,
    subtitle: book.subtitle,
    description: book.description,
    publisher: book.publisher,
    year: book.year,
    language: book.language,
    genres: book.genres,
    coverUrl: book.coverUrl,
    averageRating: book.averageRating,
    ratingsCount: book.ratingsCount,
    mature: book.mature,
    replacementPrice: book.replacementPrice ? Number(book.replacementPrice) : null,
    archived: book.archived,
    createdAt: book.createdAt,
    category: book.category,
    authors: book.bookAuthors.map((ba) => ba.author),
    totalCopies: activeCopies.length,
    availableCopies,
    earliestReturnDate: availableCopies === 0 ? (openDueDates[0] ?? null) : null,
    waitingQueueCount: waitingQueue.length,
    myActiveLoan: myActiveLoan
      ? {
          id: myActiveLoan.id,
          issuedAt: myActiveLoan.issuedAt,
          dueAt: myActiveLoan.dueAt,
          renewCount: myActiveLoan.renewCount,
          renewalsRemaining: Math.max(0, settings.maxRenewals - myActiveLoan.renewCount),
        }
      : null,
    myReservation: myReservation
      ? {
          id: myReservation.id,
          status: myReservation.status,
          expiresAt: myReservation.expiresAt,
          queuePosition: myQueuePosition,
        }
      : null,
    lendingRules: {
      loanDays: settings.loanDays,
      maxLoans: settings.maxLoans,
      maxRenewals: settings.maxRenewals,
      holdDays: settings.holdDays,
      finePerDay: settings.finePerDay,
      maxUnpaidFines: settings.maxUnpaidFines,
    },
    copies: book.copies.map((c) => ({
      id: c.id,
      barcode: c.barcode,
      shelfLocation: c.shelfLocation,
      condition: c.condition,
      status: c.status,
      dueAt: c.loans[0]?.dueAt ?? null,
    })),
  };
}

export async function createBook(
  actorId: string,
  input: {
    isbn: string;
    title: string;
    subtitle?: string | null;
    description?: string | null;
    publisher?: string | null;
    year?: number | null;
    language: string;
    coverUrl?: string | null;
    categoryId: string;
    replacementPrice?: number | null;
    authors: string[];
  },
) {
  const existing = await prisma.book.findUnique({ where: { isbn: input.isbn.trim() } });
  if (existing) {
    throw new AppError(409, 'ISBN_EXISTS', 'A book with this ISBN already exists in the catalog.');
  }

  const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
  if (!category) {
    throw new AppError(400, 'INVALID_CATEGORY', 'The selected category does not exist.');
  }

  const created = await prisma.$transaction(async (tx) => {
    const book = await tx.book.create({
      data: {
        isbn: input.isbn.trim(),
        title: input.title.trim(),
        subtitle: input.subtitle?.trim() || null,
        description: input.description?.trim() || null,
        publisher: input.publisher?.trim() || null,
        year: input.year ?? null,
        language: input.language.trim(),
        coverUrl: input.coverUrl?.trim() || null,
        categoryId: input.categoryId,
        replacementPrice: input.replacementPrice ?? null,
      },
    });

    for (const rawName of input.authors) {
      const name = rawName.trim();
      if (!name) continue;
      const author = await tx.author.upsert({
        where: { name },
        update: {},
        create: { name },
      });
      await tx.bookAuthor.create({
        data: { bookId: book.id, authorId: author.id },
      });
    }

    await recordAuditLog(
      {
        actorId,
        action: 'BOOK_CREATED',
        entity: 'book',
        entityId: book.id,
        details: { isbn: book.isbn, title: book.title },
      },
      tx,
    );

    return book;
  });

  return getBookDetail(created.id);
}

export async function updateBook(
  actorId: string,
  bookId: string,
  input: {
    isbn?: string;
    title?: string;
    subtitle?: string | null;
    description?: string | null;
    publisher?: string | null;
    year?: number | null;
    language?: string;
    coverUrl?: string | null;
    categoryId?: string;
    replacementPrice?: number | null;
    archived?: boolean;
    authors?: string[];
  },
) {
  const existing = await prisma.book.findUnique({ where: { id: bookId } });
  if (!existing) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'The requested book could not be found.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.book.update({
      where: { id: bookId },
      data: {
        ...(input.isbn !== undefined ? { isbn: input.isbn.trim() } : {}),
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.subtitle !== undefined ? { subtitle: input.subtitle?.trim() || null } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim() || null }
          : {}),
        ...(input.publisher !== undefined ? { publisher: input.publisher?.trim() || null } : {}),
        ...(input.year !== undefined ? { year: input.year } : {}),
        ...(input.language !== undefined ? { language: input.language.trim() } : {}),
        ...(input.coverUrl !== undefined ? { coverUrl: input.coverUrl?.trim() || null } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.replacementPrice !== undefined
          ? { replacementPrice: input.replacementPrice }
          : {}),
        ...(input.archived !== undefined ? { archived: input.archived } : {}),
      },
    });

    if (input.authors) {
      await tx.bookAuthor.deleteMany({ where: { bookId } });
      for (const rawName of input.authors) {
        const name = rawName.trim();
        if (!name) continue;
        const author = await tx.author.upsert({
          where: { name },
          update: {},
          create: { name },
        });
        await tx.bookAuthor.create({
          data: { bookId, authorId: author.id },
        });
      }
    }

    await recordAuditLog(
      {
        actorId,
        action: 'BOOK_UPDATED',
        entity: 'book',
        entityId: bookId,
        details: { title: input.title ?? existing.title, archived: input.archived },
      },
      tx,
    );
  });

  return getBookDetail(bookId);
}

export async function archiveBook(actorId: string, bookId: string) {
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'The requested book could not be found.');
  }

  const openLoans = await prisma.loan.count({
    where: { copy: { bookId }, returnedAt: null },
  });
  if (openLoans > 0) {
    throw new AppError(
      409,
      'BOOK_HAS_OPEN_LOANS',
      `Cannot archive this title while ${openLoans} physical ${openLoans === 1 ? 'copy is' : 'copies are'} currently on loan.`,
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.book.update({
      where: { id: bookId },
      data: { archived: true },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'BOOK_ARCHIVED',
        entity: 'book',
        entityId: bookId,
        details: { title: book.title, isbn: book.isbn },
      },
      tx,
    );
  });

  return { id: bookId, archived: true };
}

export async function addCopy(
  actorId: string,
  bookId: string,
  input: { barcode: string; shelfLocation: string; condition?: string; status?: CopyStatus },
) {
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) {
    throw new AppError(404, 'BOOK_NOT_FOUND', 'The requested book could not be found.');
  }

  const existingBarcode = await prisma.copy.findUnique({
    where: { barcode: input.barcode.trim() },
  });
  if (existingBarcode) {
    throw new AppError(409, 'BARCODE_EXISTS', 'A physical copy with this barcode already exists.');
  }

  const copy = await prisma.$transaction(async (tx) => {
    const created = await tx.copy.create({
      data: {
        bookId,
        barcode: input.barcode.trim(),
        shelfLocation: input.shelfLocation.trim(),
        condition: input.condition?.trim() || 'Good',
        status: input.status ?? CopyStatus.available,
      },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'COPY_CREATED',
        entity: 'copy',
        entityId: created.id,
        details: { bookId, barcode: created.barcode, shelfLocation: created.shelfLocation },
      },
      tx,
    );
    return created;
  });

  return copy;
}

export async function updateCopy(
  actorId: string,
  bookId: string,
  copyId: string,
  input: { shelfLocation?: string; condition?: string; status?: CopyStatus },
) {
  const copy = await prisma.copy.findFirst({ where: { id: copyId, bookId } });
  if (!copy) {
    throw new AppError(404, 'COPY_NOT_FOUND', 'The requested physical copy could not be found.');
  }

  if (copy.status === CopyStatus.on_loan && input.status && input.status !== CopyStatus.on_loan) {
    throw new AppError(
      409,
      'COPY_ON_LOAN',
      'Return the active loan at the circulation desk before changing this copy status.',
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.copy.update({
      where: { id: copyId },
      data: {
        ...(input.shelfLocation !== undefined
          ? { shelfLocation: input.shelfLocation.trim() }
          : {}),
        ...(input.condition !== undefined ? { condition: input.condition.trim() } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'COPY_UPDATED',
        entity: 'copy',
        entityId: copyId,
        details: input,
      },
      tx,
    );
    return res;
  });

  return updated;
}

export async function createCategory(
  actorId: string,
  input: { name: string; parentId?: string | null },
) {
  const created = await prisma.$transaction(async (tx) => {
    const cat = await tx.category.create({
      data: {
        name: input.name.trim(),
        parentId: input.parentId || null,
      },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'CATEGORY_CREATED',
        entity: 'category',
        entityId: cat.id,
        details: { name: cat.name, parentId: cat.parentId },
      },
      tx,
    );
    return cat;
  });
  return created;
}

export async function updateCategory(
  actorId: string,
  categoryId: string,
  input: { name?: string; parentId?: string | null },
) {
  const updated = await prisma.$transaction(async (tx) => {
    const cat = await tx.category.update({
      where: { id: categoryId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      },
    });
    await recordAuditLog(
      {
        actorId,
        action: 'CATEGORY_UPDATED',
        entity: 'category',
        entityId: cat.id,
        details: input,
      },
      tx,
    );
    return cat;
  });
  return updated;
}

export async function deleteCategory(actorId: string, categoryId: string) {
  const bookCount = await prisma.book.count({ where: { categoryId } });
  if (bookCount > 0) {
    throw new AppError(
      409,
      'CATEGORY_IN_USE',
      `Cannot delete this category because ${bookCount} catalog titles are assigned to it.`,
    );
  }
  await prisma.$transaction(async (tx) => {
    await tx.category.delete({ where: { id: categoryId } });
    await recordAuditLog(
      {
        actorId,
        action: 'CATEGORY_DELETED',
        entity: 'category',
        entityId: categoryId,
      },
      tx,
    );
  });
  return { deleted: true };
}
