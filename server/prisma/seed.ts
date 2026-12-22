import 'dotenv/config';
import argon2 from 'argon2';
import {
  PrismaClient,
  UserRole,
  UserStatus,
  CopyStatus,
  ReservationStatus,
  FineReason,
  FineStatus,
  NotificationType,
} from '@prisma/client';
import { SEED_BOOKS, SEED_CATEGORIES } from './seed-books-data';

const prisma = new PrismaClient();

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

async function main() {
  console.log('Seeding Alder & Oak Municipal Library database...');

  // 1. Settings (idempotent upsert)
  const defaultSettings: Record<string, string> = {
    loan_days: '14',
    max_loans: '5',
    max_renewals: '2',
    fine_per_day: '1.00',
    hold_days: '3',
    max_unpaid_fines: '10.00',
    due_soon_days: '2',
    holidays: JSON.stringify(['2026-12-25', '2027-01-01']),
  };

  for (const [key, value] of Object.entries(defaultSettings)) {
    await prisma.setting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }

  // 2. Demo accounts for every role (marked verified on seed; never use weak public defaults in production)
  const isProd = process.env.NODE_ENV === 'production';
  const weakPasswords = new Set(['AdminPass123!', 'LibrarianPass123!', 'MemberPass123!']);

  function resolveSeedPassword(envKey: string, devFallback: string): string {
    const fromEnv = process.env[envKey]?.trim();
    if (fromEnv) {
      if (isProd && (fromEnv.length < 12 || weakPasswords.has(fromEnv))) {
        throw new Error(
          `${envKey} must be at least 12 characters and must not use a known demo password in production.`,
        );
      }
      return fromEnv;
    }
    if (isProd) {
      throw new Error(
        `Refusing to seed demo/staff accounts in production without ${envKey} set in environment variables.`,
      );
    }
    return devFallback;
  }

  const adminHash = await argon2.hash(resolveSeedPassword('SEED_ADMIN_PASSWORD', 'AdminPass123!'));
  const librarianHash = await argon2.hash(
    resolveSeedPassword('SEED_LIBRARIAN_PASSWORD', 'LibrarianPass123!'),
  );
  const memberHash = await argon2.hash(resolveSeedPassword('SEED_MEMBER_PASSWORD', 'MemberPass123!'));

  const now = new Date();

  const adminUser = await prisma.user.upsert({
    where: { email: 'tariq.mahmood@alderoaklibrary.org' },
    update: { emailVerifiedAt: now },
    create: {
      name: 'Tariq Mahmood',
      email: 'tariq.mahmood@alderoaklibrary.org',
      passwordHash: adminHash,
      emailVerifiedAt: now,
      role: UserRole.admin,
      status: UserStatus.active,
    },
  });

  const librarianUser = await prisma.user.upsert({
    where: { email: 'nadia.farooq@alderoaklibrary.org' },
    update: { emailVerifiedAt: now },
    create: {
      name: 'Nadia Farooq',
      email: 'nadia.farooq@alderoaklibrary.org',
      passwordHash: librarianHash,
      emailVerifiedAt: now,
      role: UserRole.librarian,
      status: UserStatus.active,
    },
  });

  await prisma.user.upsert({
    where: { email: 'claire.whitaker@alderoaklibrary.org' },
    update: { emailVerifiedAt: now },
    create: {
      name: 'Claire Whitaker',
      email: 'claire.whitaker@alderoaklibrary.org',
      passwordHash: librarianHash,
      emailVerifiedAt: now,
      role: UserRole.librarian,
      status: UserStatus.active,
    },
  });

  const memberAmina = await prisma.user.upsert({
    where: { email: 'amina.siddiqui@example.org' },
    update: { emailVerifiedAt: now },
    create: {
      name: 'Amina Siddiqui',
      email: 'amina.siddiqui@example.org',
      passwordHash: memberHash,
      emailVerifiedAt: now,
      role: UserRole.member,
      status: UserStatus.active,
      memberProfile: {
        create: {
          memberNo: 'MEM-2025-0001',
          phone: '+92-300-4112233',
          address: '42 Model Town Extension, Lahore',
          joinedOn: addDays(now, -220),
          membershipExpiry: addDays(now, 145),
        },
      },
    },
  });

  const memberDaniel = await prisma.user.upsert({
    where: { email: 'daniel.okafor@example.org' },
    update: { emailVerifiedAt: now },
    create: {
      name: 'Daniel Okafor',
      email: 'daniel.okafor@example.org',
      passwordHash: memberHash,
      emailVerifiedAt: now,
      role: UserRole.member,
      status: UserStatus.active,
      memberProfile: {
        create: {
          memberNo: 'MEM-2024-0042',
          phone: '+92-321-5549012',
          address: '18 Canal View Housing Society, Lahore',
          joinedOn: addDays(now, -410),
          membershipExpiry: addDays(now, 210),
        },
      },
    },
  });

  const memberSana = await prisma.user.upsert({
    where: { email: 'sana.khalid@example.org' },
    update: { emailVerifiedAt: now },
    create: {
      name: 'Sana Khalid',
      email: 'sana.khalid@example.org',
      passwordHash: memberHash,
      emailVerifiedAt: now,
      role: UserRole.member,
      status: UserStatus.active,
      memberProfile: {
        create: {
          memberNo: 'MEM-2025-0018',
          phone: '+92-333-8821904',
          address: '7-B Gulberg III, Lahore',
          joinedOn: addDays(now, -90),
          membershipExpiry: addDays(now, 275),
        },
      },
    },
  });

  await prisma.user.upsert({
    where: { email: 'robert.chen@example.org' },
    update: { emailVerifiedAt: now },
    create: {
      name: 'Robert Chen',
      email: 'robert.chen@example.org',
      passwordHash: memberHash,
      emailVerifiedAt: now,
      role: UserRole.member,
      status: UserStatus.suspended,
      memberProfile: {
        create: {
          memberNo: 'MEM-2023-0109',
          phone: '+92-301-7710293',
          address: '115 Johar Town Block G, Lahore',
          joinedOn: addDays(now, -700),
          membershipExpiry: addDays(now, 90),
        },
      },
    },
  });

  await prisma.user.upsert({
    where: { email: 'maria.gonzalez@example.org' },
    update: { emailVerifiedAt: now },
    create: {
      name: 'Maria Gonzalez',
      email: 'maria.gonzalez@example.org',
      passwordHash: memberHash,
      emailVerifiedAt: now,
      role: UserRole.member,
      status: UserStatus.active,
      memberProfile: {
        create: {
          memberNo: 'MEM-2022-0077',
          phone: '+92-345-6102984',
          address: '29 Garden Town, Lahore',
          joinedOn: addDays(now, -900),
          membershipExpiry: addDays(now, -30),
        },
      },
    },
  });

  // 3. Categories (two-pass for parent relationships)
  const categoryMap = new Map<string, string>();
  for (const cat of SEED_CATEGORIES.filter((c) => !c.parent)) {
    const created = await prisma.category.upsert({
      where: { name: cat.name },
      update: {},
      create: { name: cat.name },
    });
    categoryMap.set(cat.name, created.id);
  }
  for (const cat of SEED_CATEGORIES.filter((c) => c.parent)) {
    const parentId = categoryMap.get(cat.parent!);
    const created = await prisma.category.upsert({
      where: { name: cat.name },
      update: { parentId },
      create: { name: cat.name, parentId },
    });
    categoryMap.set(cat.name, created.id);
  }

  // 4. Books, Authors, BookAuthors, and Physical Copies
  let barcodeSeq = 1001;
  const seededCopiesByIsbn = new Map<string, string[]>();
  const seededBooksByIsbn = new Map<string, string>();
  const conditions = ['New', 'Good', 'Good', 'Fair', 'Worn'];

  for (let i = 0; i < SEED_BOOKS.length; i++) {
    const b = SEED_BOOKS[i];
    const categoryId = categoryMap.get(b.category) ?? categoryMap.get('Literature')!;
    const coverUrl = b.hasCover
      ? `https://covers.openlibrary.org/b/isbn/${b.isbn}-M.jpg?default=false`
      : null;

    const book = await prisma.book.upsert({
      where: { isbn: b.isbn },
      update: {},
      create: {
        isbn: b.isbn,
        title: b.title,
        subtitle: b.subtitle ?? null,
        description: b.description,
        publisher: b.publisher,
        year: b.year,
        language: b.language,
        coverUrl,
        categoryId,
        replacementPrice: b.replacementPrice,
        archived: false,
      },
    });
    seededBooksByIsbn.set(b.isbn, book.id);

    for (const authorName of b.authors) {
      const author = await prisma.author.upsert({
        where: { name: authorName },
        update: {},
        create: { name: authorName },
      });
      await prisma.bookAuthor.upsert({
        where: { bookId_authorId: { bookId: book.id, authorId: author.id } },
        update: {},
        create: { bookId: book.id, authorId: author.id },
      });
    }

    const existingCopies = await prisma.copy.findMany({ where: { bookId: book.id } });
    if (existingCopies.length === 0) {
      const copyIds: string[] = [];
      for (let c = 0; c < b.copiesCount; c++) {
        const barcode = `AOML-${String(barcodeSeq++).padStart(6, '0')}`;
        let status: CopyStatus = CopyStatus.available;
        // Include a small realistic spread of damaged/lost/withdrawn copies on later books
        if (i === 12 && c === b.copiesCount - 1) status = CopyStatus.damaged;
        if (i === 25 && c === b.copiesCount - 1) status = CopyStatus.lost;
        if (i === 40 && c === b.copiesCount - 1) status = CopyStatus.withdrawn;

        const createdCopy = await prisma.copy.create({
          data: {
            bookId: book.id,
            barcode,
            shelfLocation: `${b.shelfPrefix} c.${c + 1}`,
            condition: conditions[(i + c) % conditions.length],
            status,
          },
        });
        copyIds.push(createdCopy.id);
      }
      seededCopiesByIsbn.set(b.isbn, copyIds);
    } else {
      seededCopiesByIsbn.set(
        b.isbn,
        existingCopies.map((c) => c.id),
      );
    }
  }

  // 5. Realistic active loans, historical returned loans, fines, reservations & notifications
  const existingLoansCount = await prisma.loan.count();
  if (existingLoansCount === 0) {
    const ddiaCopies = seededCopiesByIsbn.get('9781449373320')!;
    const clrsCopies = seededCopiesByIsbn.get('9780262046305')!;
    const orwellCopies = seededCopiesByIsbn.get('9780451524935')!;
    const iqbalCopies = seededCopiesByIsbn.get('9789693514728')!;
    const ecoCopies = seededCopiesByIsbn.get('9780143115762')!;

    // Amina: 1 loan due in 2 days (due soon), 1 loan due in 10 days, 1 past returned loan
    await prisma.loan.create({
      data: {
        copyId: ddiaCopies[0],
        userId: memberAmina.id,
        issuedBy: librarianUser.id,
        issuedAt: addDays(now, -12),
        dueAt: addDays(now, 2),
        renewCount: 1,
      },
    });
    await prisma.copy.update({
      where: { id: ddiaCopies[0] },
      data: { status: CopyStatus.on_loan },
    });

    await prisma.loan.create({
      data: {
        copyId: iqbalCopies[0],
        userId: memberAmina.id,
        issuedBy: librarianUser.id,
        issuedAt: addDays(now, -4),
        dueAt: addDays(now, 10),
        renewCount: 0,
      },
    });
    await prisma.copy.update({
      where: { id: iqbalCopies[0] },
      data: { status: CopyStatus.on_loan },
    });

    // Historical returned loan for Amina
    await prisma.loan.create({
      data: {
        copyId: clrsCopies[0],
        userId: memberAmina.id,
        issuedBy: librarianUser.id,
        issuedAt: addDays(now, -40),
        dueAt: addDays(now, -26),
        returnedAt: addDays(now, -28),
        renewCount: 0,
      },
    });

    // Daniel: 1 overdue loan (14 days past due) + unpaid fine ($14.00 > $10.00 threshold)
    const overdueLoan = await prisma.loan.create({
      data: {
        copyId: orwellCopies[0],
        userId: memberDaniel.id,
        issuedBy: librarianUser.id,
        issuedAt: addDays(now, -28),
        dueAt: addDays(now, -14),
        renewCount: 0,
      },
    });
    await prisma.copy.update({
      where: { id: orwellCopies[0] },
      data: { status: CopyStatus.on_loan },
    });

    await prisma.fine.create({
      data: {
        loanId: overdueLoan.id,
        userId: memberDaniel.id,
        amount: 14.0,
        reason: FineReason.overdue,
        status: FineStatus.unpaid,
      },
    });

    // Sana: 1 paid historical fine + 1 ready reservation
    const sanaPastLoan = await prisma.loan.create({
      data: {
        copyId: ecoCopies[1],
        userId: memberSana.id,
        issuedBy: librarianUser.id,
        issuedAt: addDays(now, -35),
        dueAt: addDays(now, -21),
        returnedAt: addDays(now, -18),
        renewCount: 0,
      },
    });
    await prisma.fine.create({
      data: {
        loanId: sanaPastLoan.id,
        userId: memberSana.id,
        amount: 3.0,
        reason: FineReason.overdue,
        status: FineStatus.paid,
        paidAt: addDays(now, -18),
      },
    });

    // Reservation ready for Sana on Name of the Rose
    const ecoBookId = seededBooksByIsbn.get('9780143115762')!;
    await prisma.copy.update({
      where: { id: ecoCopies[0] },
      data: { status: CopyStatus.reserved },
    });
    await prisma.reservation.create({
      data: {
        bookId: ecoBookId,
        userId: memberSana.id,
        status: ReservationStatus.ready,
        readyAt: addDays(now, -1),
        expiresAt: addDays(now, 2),
      },
    });

    // Notifications
    await prisma.notification.createMany({
      data: [
        {
          userId: memberAmina.id,
          type: NotificationType.due_soon,
          message:
            'Designing Data-Intensive Applications is due in 2 days. You have 1 renewal left.',
          read: false,
        },
        {
          userId: memberDaniel.id,
          type: NotificationType.overdue,
          message:
            'Nineteen Eighty-Four is 14 days overdue. An unpaid fine of $14.00 has been added to your account.',
          read: false,
        },
        {
          userId: memberSana.id,
          type: NotificationType.reservation_ready,
          message:
            'Your reserved copy of The Name of the Rose is ready for pickup at the circulation desk.',
          read: false,
        },
      ],
    });

    // Audit log seed entry
    await prisma.auditLog.create({
      data: {
        actorId: adminUser.id,
        action: 'SETTINGS_INITIALIZED',
        entity: 'settings',
        entityId: 'system',
        details: defaultSettings,
      },
    });
  }

  const [bookCount, copyCount, authorCount, userCount] = await Promise.all([
    prisma.book.count(),
    prisma.copy.count(),
    prisma.author.count(),
    prisma.user.count(),
  ]);

  console.log(
    `Seed complete: ${bookCount} books, ${copyCount} physical copies, ${authorCount} authors, ${userCount} users.`,
  );
  if (!isProd) {
    console.log('Local development demo accounts (verified):');
    console.log('  Admin:     tariq.mahmood@alderoaklibrary.org');
    console.log('  Librarian: nadia.farooq@alderoaklibrary.org');
    console.log('  Member:    amina.siddiqui@example.org');
    console.log('  Overdue:   daniel.okafor@example.org');
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
