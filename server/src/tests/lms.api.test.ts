import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { CopyStatus, UserRole, UserStatus } from '@prisma/client';
import { createApp } from '../app';
import { prisma } from '../config/prisma';
import { runDueSoonReminders, runHoldExpiryScan, runOverdueScan } from '../jobs/scheduler';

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
});
