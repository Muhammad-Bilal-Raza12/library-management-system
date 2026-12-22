import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { CopyStatus, UserRole, UserStatus } from '@prisma/client';
import { createApp } from '../app';
import { prisma } from '../config/prisma';
import { runDueSoonReminders, runHoldExpiryScan, runOverdueScan } from '../jobs/scheduler';
import { clearTestOutbox, getTestOutbox } from '../utils/email';

const app = createApp();

async function cleanDb() {
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.fine.deleteMany();
  await prisma.reservation.deleteMany();
  await prisma.loan.deleteMany();
  await prisma.copy.deleteMany();
  await prisma.bookAuthor.deleteMany();
  await prisma.book.deleteMany();
  await prisma.author.deleteMany();
  await prisma.category.deleteMany();
  await prisma.emailVerificationOtp.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.memberProfile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.setting.deleteMany();
}

describe('Phases 2–5 — Catalog, Circulation, Reservations, Fines, Jobs, Reports & Admin', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    clearTestOutbox();
    await cleanDb();
    await prisma.setting.createMany({
      data: [
        { key: 'loan_days', value: '14' },
        { key: 'max_loans', value: '5' },
        { key: 'max_renewals', value: '2' },
        { key: 'fine_per_day', value: '1.00' },
        { key: 'hold_days', value: '3' },
        { key: 'max_unpaid_fines', value: '10.00' },
        { key: 'due_soon_days', value: '2' },
        { key: 'holidays', value: '[]' },
      ],
    });
  });

  afterAll(async () => {
    await cleanDb();
    await prisma.$disconnect();
  });

  async function seedActors() {
    const hash = await argon2.hash('TestPass123!');
    const futureExpiry = new Date(Date.now() + 180 * 86400000);
    const verifiedAt = new Date();

    const admin = await prisma.user.create({
      data: {
        name: 'Admin Tariq',
        email: 'admin@lms.test',
        passwordHash: hash,
        emailVerifiedAt: verifiedAt,
        role: UserRole.admin,
      },
    });
    const librarian = await prisma.user.create({
      data: {
        name: 'Librarian Nadia',
        email: 'librarian@lms.test',
        passwordHash: hash,
        emailVerifiedAt: verifiedAt,
        role: UserRole.librarian,
      },
    });
    const member1 = await prisma.user.create({
      data: {
        name: 'Amina Siddiqui',
        email: 'amina@lms.test',
        passwordHash: hash,
        emailVerifiedAt: verifiedAt,
        role: UserRole.member,
        memberProfile: { create: { memberNo: 'MEM-2026-0001', membershipExpiry: futureExpiry } },
      },
    });
    const member2 = await prisma.user.create({
      data: {
        name: 'Sana Khalid',
        email: 'sana@lms.test',
        passwordHash: hash,
        emailVerifiedAt: verifiedAt,
        role: UserRole.member,
        memberProfile: { create: { memberNo: 'MEM-2026-0002', membershipExpiry: futureExpiry } },
      },
    });
    const suspended = await prisma.user.create({
      data: {
        name: 'Suspended Member',
        email: 'suspended@lms.test',
        passwordHash: hash,
        emailVerifiedAt: verifiedAt,
        role: UserRole.member,
        status: UserStatus.suspended,
        memberProfile: { create: { memberNo: 'MEM-2026-0003', membershipExpiry: futureExpiry } },
      },
    });

    const cat = await prisma.category.create({ data: { name: 'Computer Science' } });

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({ email: 'admin@lms.test', password: 'TestPass123!' });

    const libAgent = request.agent(app);
    await libAgent.post('/api/auth/login').send({ email: 'librarian@lms.test', password: 'TestPass123!' });

    const m1Agent = request.agent(app);
    await m1Agent.post('/api/auth/login').send({ email: 'amina@lms.test', password: 'TestPass123!' });

    const m2Agent = request.agent(app);
    await m2Agent.post('/api/auth/login').send({ email: 'sana@lms.test', password: 'TestPass123!' });

    return { admin, librarian, member1, member2, suspended, cat, adminAgent, libAgent, m1Agent, m2Agent };
  }

  it('supports catalog CRUD, search, filtering, copy management, and archiving', async () => {
    const { cat, libAgent, m1Agent } = await seedActors();

    // Member cannot create book (403)
    const forbidden = await m1Agent.post('/api/books').send({
      isbn: '9781449373320',
      title: 'Designing Data-Intensive Applications',
      language: 'English',
      categoryId: cat.id,
      authors: ['Martin Kleppmann'],
    });
    expect(forbidden.status).toBe(403);

    // Librarian creates book
    const created = await libAgent.post('/api/books').send({
      isbn: '9781449373320',
      title: 'Designing Data-Intensive Applications',
      publisher: "O'Reilly Media",
      year: 2017,
      language: 'English',
      categoryId: cat.id,
      authors: ['Martin Kleppmann'],
    });
    expect(created.status).toBe(201);
    const bookId = created.body.data.id as string;

    // Add physical copy
    const copyRes = await libAgent.post(`/api/books/${bookId}/copies`).send({
      barcode: 'AOML-9001',
      shelfLocation: 'QA76.9.D5 c.1',
    });
    expect(copyRes.status).toBe(201);

    // Public catalog search & filter
    const searchRes = await request(app).get('/api/books?q=Kleppmann&available=true&language=English');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.length).toBe(1);
    expect(searchRes.body.data[0].availableCopies).toBe(1);
    expect(searchRes.body.pagination.total).toBe(1);

    // Real-time suggest endpoint: ignores < 2 chars, matches title/author/ISBN/subject
    const shortSuggest = await request(app).get('/api/books/suggest?q=D');
    expect(shortSuggest.status).toBe(200);
    expect(shortSuggest.body.data.length).toBe(0);

    const byIsbnSuggest = await request(app).get('/api/books/suggest?q=978-14493');
    expect(byIsbnSuggest.status).toBe(200);
    expect(byIsbnSuggest.body.data.length).toBe(1);
    expect(byIsbnSuggest.body.data[0].title).toContain('Designing Data-Intensive');

    const bySubjectSuggest = await request(app).get('/api/books/suggest?q=Computer');
    expect(bySubjectSuggest.status).toBe(200);
    expect(bySubjectSuggest.body.data.length).toBe(1);

    const emptySuggest = await request(app).get('/api/books/suggest?q=zzzznoSuchBook');
    expect(emptySuggest.status).toBe(200);
    expect(emptySuggest.body.data.length).toBe(0);

    // Book detail
    const detail = await request(app).get(`/api/books/${bookId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.copies.length).toBe(1);

    // Archive book (DELETE sets archived=true)
    const archiveRes = await libAgent.delete(`/api/books/${bookId}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.archived).toBe(true);

    // Archived book hidden from public search
    const afterArchive = await request(app).get('/api/books?q=Kleppmann');
    expect(afterArchive.body.data.length).toBe(0);
  });

  it('runs transactional issue, blocks ineligible members, renews, returns with overdue fine, and waives with reason', async () => {
    const { cat, libAgent, m1Agent } = await seedActors();

    const bookRes = await libAgent.post('/api/books').send({
      isbn: '9780262046305',
      title: 'Introduction to Algorithms',
      language: 'English',
      categoryId: cat.id,
      authors: ['Thomas H. Cormen'],
    });
    const bookId = bookRes.body.data.id as string;

    await libAgent.post(`/api/books/${bookId}/copies`).send({
      barcode: 'AOML-CIRC-01',
      shelfLocation: 'QA76.6 c.1',
    });

    // Suspended member is blocked with exact reason
    const blockedRes = await libAgent.post('/api/loans').send({
      memberNo: 'MEM-2026-0003',
      barcode: 'AOML-CIRC-01',
    });
    expect(blockedRes.status).toBe(409);
    expect(blockedRes.body.error.code).toBe('MEMBER_SUSPENDED');
    expect(blockedRes.body.error.message).toContain('suspended');

    // Valid issue to member1
    const issueRes = await libAgent.post('/api/loans').send({
      memberNo: 'MEM-2026-0001',
      barcode: 'AOML-CIRC-01',
    });
    expect(issueRes.status).toBe(201);
    const loanId = issueRes.body.data.id as string;

    // Member1 views own loans & renews once
    const myLoans = await m1Agent.get('/api/me/loans');
    expect(myLoans.status).toBe(200);
    expect(myLoans.body.data.active.length).toBe(1);

    const renewRes = await m1Agent.post(`/api/loans/${loanId}/renew`);
    expect(renewRes.status).toBe(200);
    expect(renewRes.body.data.renewCount).toBe(1);

    // Simulate overdue by backdating dueAt 5 days in the past
    await prisma.loan.update({
      where: { id: loanId },
      data: { dueAt: new Date(Date.now() - 5 * 86400000) },
    });

    // Return by barcode -> calculates $5.00+ fine and sets copy back to available
    const returnRes = await libAgent.post('/api/loans/return-by-barcode').send({
      barcode: 'AOML-CIRC-01',
    });
    expect(returnRes.status).toBe(200);
    expect(returnRes.body.data.overdueDays).toBeGreaterThanOrEqual(5);
    expect(returnRes.body.data.fine.amount).toBeGreaterThanOrEqual(5);

    const fineId = returnRes.body.data.fine.id as string;

    // Waive without reason fails (400)
    const badWaive = await libAgent.post(`/api/fines/${fineId}/waive`).send({ reason: 'ok' });
    expect(badWaive.status).toBe(400);

    // Waive with written reason succeeds (200)
    const waiveRes = await libAgent
      .post(`/api/fines/${fineId}/waive`)
      .send({ reason: 'First-time courtesy waiver approved at desk.' });
    expect(waiveRes.status).toBe(200);
    expect(waiveRes.body.data.status).toBe('waived');
  });

  it('handles FIFO reservation queue, hold ready on return, auto-pass on hold expiry, and scheduled jobs', async () => {
    const { cat, libAgent, m2Agent } = await seedActors();

    const bookRes = await libAgent.post('/api/books').send({
      isbn: '9780143115762',
      title: 'The Name of the Rose',
      language: 'English',
      categoryId: cat.id,
      authors: ['Umberto Eco'],
    });
    const bookId = bookRes.body.data.id as string;

    await libAgent.post(`/api/books/${bookId}/copies`).send({
      barcode: 'AOML-RES-01',
      shelfLocation: 'PQ4865 c.1',
    });

    // Cannot reserve while copy is available
    const earlyReserve = await m2Agent.post('/api/reservations').send({ bookId });
    expect(earlyReserve.status).toBe(409);

    // Issue the single copy to member1
    const issue = await libAgent.post('/api/loans').send({
      memberNo: 'MEM-2026-0001',
      barcode: 'AOML-RES-01',
    });
    expect(issue.status).toBe(201);

    // Member2 reserves the title -> queue position 1
    const r1 = await m2Agent.post('/api/reservations').send({ bookId });
    expect(r1.status).toBe(201);
    expect(r1.body.data.queuePosition).toBe(1);

    // Returning copy promotes Member2 to ready and sets copy to reserved
    const ret = await libAgent.post('/api/loans/return-by-barcode').send({
      barcode: 'AOML-RES-01',
    });
    expect(ret.status).toBe(200);
    expect(ret.body.data.loan.copy.status).toBe(CopyStatus.reserved);
    expect(ret.body.data.heldForNextMember.reservationId).toBe(r1.body.data.id);

    // Member2 received reservation_ready notification
    const notifRes = await m2Agent.get('/api/notifications');
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.items.some((n: { type: string }) => n.type === 'reservation_ready')).toBe(
      true,
    );

    // Backdate hold expiry and run scheduled hold-expiry job -> releases copy back to available
    await prisma.reservation.update({
      where: { id: r1.body.data.id },
      data: { expiresAt: new Date(Date.now() - 3600 * 1000) },
    });
    const expiredCount = await runHoldExpiryScan();
    expect(expiredCount).toBe(1);

    const copyAfterExpiry = await prisma.copy.findUnique({ where: { barcode: 'AOML-RES-01' } });
    expect(copyAfterExpiry?.status).toBe(CopyStatus.available);

    // Verify due-soon & overdue scheduled job runners execute cleanly
    expect(await runDueSoonReminders()).toBeTypeOf('number');
    expect((await runOverdueScan()).overdueLoans).toBeTypeOf('number');
  });

  it('serves reports with CSV export, updates admin settings, and records audit logs', async () => {
    const { adminAgent, libAgent } = await seedActors();

    // Librarian cannot edit system settings (403)
    const libSettings = await libAgent.put('/api/settings').send({ loan_days: 21 });
    expect(libSettings.status).toBe(403);

    // Admin updates settings
    const updateRes = await adminAgent
      .put('/api/settings')
      .send({ loan_days: 21, fine_per_day: 1.5, holidays: ['2026-12-25'] });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.loanDays).toBe(21);
    expect(updateRes.body.data.finePerDay).toBe(1.5);

    // Admin views audit logs
    const auditRes = await adminAgent.get('/api/audit-logs');
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.some((a: { action: string }) => a.action === 'SETTINGS_UPDATED')).toBe(
      true,
    );

    // Reports JSON & CSV
    const invJson = await libAgent.get('/api/reports/inventory');
    expect(invJson.status).toBe(200);
    expect(invJson.body.data.byStatus.length).toBeGreaterThan(0);

    const invCsv = await libAgent.get('/api/reports/inventory?format=csv');
    expect(invCsv.status).toBe(200);
    expect(invCsv.headers['content-type']).toContain('text/csv');
    expect(invCsv.text).toContain('Copy Status,Count');
  });

  it('enforces self-borrow concurrency (last copy), duplicate block, max 5 loans, self-return, and 3-day hold email', async () => {
    const { cat, libAgent, m1Agent, m2Agent } = await seedActors();

    // Create 6 books, first with 1 copy (for race & reserve test), rest with 1 copy each
    const bookIds: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const b = await libAgent.post('/api/books').send({
        isbn: `97810000000${i}0`,
        title: `Self Borrow Book ${i + 1}`,
        language: 'English',
        categoryId: cat.id,
        authors: ['Test Author'],
      });
      expect(b.status).toBe(201);
      const id = b.body.data.id as string;
      bookIds.push(id);
      await libAgent.post(`/api/books/${id}/copies`).send({
        barcode: `SELF-${i + 1}`,
        shelfLocation: `QA${i + 1} c.1`,
      });
    }

    // Race test: member1 and member2 try to borrow the LAST copy of book 0 simultaneously
    const [r1, r2] = await Promise.all([
      m1Agent.post(`/api/books/${bookIds[0]}/borrow`),
      m2Agent.post(`/api/books/${bookIds[0]}/borrow`),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winnerAgent = r1.status === 201 ? m1Agent : m2Agent;
    const loserAgent = r1.status === 201 ? m2Agent : m1Agent;
    const loserEmail = r1.status === 201 ? 'sana@lms.test' : 'amina@lms.test';
    const winningLoanId = (r1.status === 201 ? r1 : r2).body.data.id as string;

    // Winner cannot borrow the same book twice
    const dupBorrow = await winnerAgent.post(`/api/books/${bookIds[0]}/borrow`);
    expect(dupBorrow.status).toBe(409);
    expect(dupBorrow.body.error.code).toBe('ALREADY_BORROWED');

    // Loser cannot borrow when 0 copies left, so loser reserves
    const reserveRes = await loserAgent.post('/api/reservations').send({ bookId: bookIds[0] });
    expect(reserveRes.status).toBe(201);
    expect(reserveRes.body.data.queuePosition).toBe(1);

    // Winner borrows 4 more books (total 5 = limit), 6th must fail with LOAN_LIMIT_REACHED
    for (let i = 1; i <= 4; i += 1) {
      const res = await winnerAgent.post(`/api/books/${bookIds[i]}/borrow`);
      expect(res.status).toBe(201);
    }
    const sixth = await winnerAgent.post(`/api/books/${bookIds[5]}/borrow`);
    expect(sixth.status).toBe(409);
    expect(sixth.body.error.code).toBe('LOAN_LIMIT_REACHED');

    // Loser cannot return winner's loan (403)
    const unauthorizedReturn = await loserAgent.post(`/api/loans/${winningLoanId}/return`);
    expect(unauthorizedReturn.status).toBe(403);

    // Winner self-returns book 0 -> promotes loser to 3-day ready hold and emails them!
    clearTestOutbox();
    const selfReturn = await winnerAgent.post(`/api/loans/${winningLoanId}/return`);
    expect(selfReturn.status).toBe(200);
    expect(selfReturn.body.data.heldForNextMember).toBeTruthy();

    const holdEmail = getTestOutbox().find((m) => m.to === loserEmail);
    expect(holdEmail).toBeTruthy();
    expect(holdEmail?.subject.toLowerCase()).toContain('ready');
    expect(holdEmail?.text).toContain('3 days');

    // Check /me/loans live overdue calculation for winner
    const otherLoanId = (await winnerAgent.get('/api/me/loans')).body.data.active[0].id as string;
    await prisma.loan.update({
      where: { id: otherLoanId },
      data: { dueAt: new Date(Date.now() - 4 * 86400000) },
    });
    const myLoansAfter = await winnerAgent.get('/api/me/loans');
    const overdueRow = myLoansAfter.body.data.active.find(
      (l: { id: string }) => l.id === otherLoanId,
    );
    expect(overdueRow.isOverdue).toBe(true);
    expect(overdueRow.overdueDays).toBeGreaterThanOrEqual(4);
    expect(overdueRow.estimatedFine).toBeGreaterThanOrEqual(4);

    // Loser can now borrow their held copy straight from reservation
    const borrowHeld = await loserAgent.post(`/api/books/${bookIds[0]}/borrow`);
    expect(borrowHeld.status).toBe(201);
  });

  it('orders mature books last in every sort, excludes them when requested, and pushes them last in suggest', async () => {
    const cat = await prisma.category.create({ data: { name: 'General Fiction' } });
    const author = await prisma.author.create({ data: { name: 'Order Author' } });

    const bTop = await prisma.book.create({
      data: {
        isbn: '9781111111111',
        title: 'Zebra Great Read',
        year: 2020,
        language: 'English',
        categoryId: cat.id,
        qualityScore: 9.5,
        mature: false,
        hasProperCover: true,
        bookAuthors: { create: { authorId: author.id } },
      },
    });
    const bAlpha = await prisma.book.create({
      data: {
        isbn: '9781111111112',
        title: 'Middle Good Book',
        year: 1995,
        language: 'English',
        categoryId: cat.id,
        qualityScore: 4.1,
        mature: false,
        hasProperCover: true,
        bookAuthors: { create: { authorId: author.id } },
      },
    });
    const bMature = await prisma.book.create({
      data: {
        isbn: '9781111111113',
        title: 'AAA Adult Novel',
        year: 2024,
        language: 'English',
        categoryId: cat.id,
        qualityScore: 9.9,
        mature: true,
        hasProperCover: true,
        bookAuthors: { create: { authorId: author.id } },
      },
    });

    // Default (featured): top safe book first, mature book strictly last despite higher raw score
    const featuredRes = await request(app).get('/api/books');
    expect(featuredRes.status).toBe(200);
    expect(featuredRes.body.data.map((b: { id: string }) => b.id)).toEqual([
      bTop.id,
      bAlpha.id,
      bMature.id,
    ]);

    // Every sort order keeps mature last
    for (const sort of ['title_asc', 'title_desc', 'year_desc', 'year_asc', 'newest']) {
      const res = await request(app).get(`/api/books?sort=${sort}`);
      expect(res.status).toBe(200);
      const ids = res.body.data.map((b: { id: string }) => b.id);
      expect(ids[ids.length - 1]).toBe(bMature.id);
    }

    // excludeMature=true hides mature books completely (home page / featured sections)
    const safeOnly = await request(app).get('/api/books?excludeMature=true');
    expect(safeOnly.status).toBe(200);
    expect(safeOnly.body.data.map((b: { id: string }) => b.id)).toEqual([bTop.id, bAlpha.id]);

    // Suggest lists mature matches last even if title starts with query
    const suggestRes = await request(app).get('/api/books/suggest?q=Order%20Author');
    expect(suggestRes.status).toBe(200);
    const suggestIds = suggestRes.body.data.map((b: { id: string }) => b.id);
    expect(suggestIds[suggestIds.length - 1]).toBe(bMature.id);
    expect(suggestRes.body.data[suggestRes.body.data.length - 1].mature).toBe(true);
  });
});
