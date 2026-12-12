import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { UserRole, UserStatus } from '@prisma/client';
import { createApp } from '../app';
import { prisma } from '../config/prisma';

const app = createApp();

async function resetTestDb() {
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
  await prisma.passwordResetToken.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.memberProfile.deleteMany();
  await prisma.user.deleteMany();
}

describe('Phase 1 — Auth, Roles, Cookies, CSRF, and DB Constraints', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetTestDb();
  });

  afterAll(async () => {
    await resetTestDb();
    await prisma.$disconnect();
  });

  it('registers a member, sets httpOnly cookies, and creates member_profile', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Hira Nawaz',
      email: 'hira.nawaz@example.org',
      password: 'StrongPassword123!',
      phone: '+92-300-1234567',
    });

    expect(res.status).toBe(201);
    expect(res.body.error).toBeNull();
    expect(res.body.pagination).toBeNull();
    expect(res.body.data.user.email).toBe('hira.nawaz@example.org');
    expect(res.body.data.user.role).toBe('member');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.memberProfile.memberNo).toMatch(/^MEM-\d{4}-\d{6}$/);

    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(true);
    expect(cookies.some((c) => c.startsWith('refresh_token=') && c.includes('HttpOnly'))).toBe(true);
    expect(cookies.some((c) => c.includes('SameSite=Lax'))).toBe(true);
  });

  it('rejects duplicate email with 409 and invalid payload with 400', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Bilal Tariq',
      email: 'bilal.tariq@example.org',
      password: 'StrongPassword123!',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Bilal Duplicate',
      email: 'bilal.tariq@example.org',
      password: 'StrongPassword123!',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.data).toBeNull();
    expect(dup.body.error.code).toBe('EMAIL_EXISTS');

    const bad = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    expect(bad.body.error.details.length).toBeGreaterThanOrEqual(2);
  });

  it('logs in, accesses /api/me, updates profile, rotates refresh token, and logs out', async () => {
    const agent = request.agent(app);

    await agent.post('/api/auth/register').send({
      name: 'Zainab Ali',
      email: 'zainab.ali@example.org',
      password: 'StrongPassword123!',
    });

    // Wrong password returns 401
    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'zainab.ali@example.org',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    // Valid login
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'zainab.ali@example.org',
      password: 'StrongPassword123!',
    });
    expect(loginRes.status).toBe(200);
    const initialCookies = loginRes.headers['set-cookie'] as unknown as string[];
    const oldRefreshCookie = initialCookies.find((c) => c.startsWith('refresh_token='))!;

    // GET /api/me
    const meRes = await agent.get('/api/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('zainab.ali@example.org');

    // PUT /api/me
    const updateRes = await agent.put('/api/me').send({
      name: 'Zainab Ali Khan',
      address: '12 Mall Road, Lahore',
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Zainab Ali Khan');
    expect(updateRes.body.data.memberProfile.address).toBe('12 Mall Road, Lahore');

    // Refresh rotates token
    const refreshRes = await agent.post('/api/auth/refresh');
    expect(refreshRes.status).toBe(200);

    // Reusing old revoked refresh token fails with 401
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', oldRefreshCookie.split(';')[0]);
    expect(reuseRes.status).toBe(401);

    // Logout clears cookies and revokes session
    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await agent.get('/api/me');
    expect(afterLogoutMe.status).toBe(401);
  });

  it('completes forgot-password and one-time reset-password flow', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Omar Farooq',
      email: 'omar.farooq@example.org',
      password: 'OldPassword123!',
    });

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'omar.farooq@example.org' });
    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.resetToken as string;
    expect(resetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      newPassword: 'NewPassword456!',
    });
    expect(resetRes.status).toBe(200);

    // Token cannot be reused
    const reuseRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      newPassword: 'AnotherPassword789!',
    });
    expect(reuseRes.status).toBe(400);

    // Old password fails, new password succeeds
    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'omar.farooq@example.org',
      password: 'OldPassword123!',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'omar.farooq@example.org',
      password: 'NewPassword456!',
    });
    expect(newLogin.status).toBe(200);
  });

  it('enforces role-based access control across guest, member, librarian, and admin', async () => {
    const hash = await argon2.hash('Pass12345!');
    await prisma.user.createMany({
      data: [
        {
          name: 'Member User',
          email: 'member@test.org',
          passwordHash: hash,
          role: UserRole.member,
          status: UserStatus.active,
        },
        {
          name: 'Librarian User',
          email: 'librarian@test.org',
          passwordHash: hash,
          role: UserRole.librarian,
          status: UserStatus.active,
        },
        {
          name: 'Admin User',
          email: 'admin@test.org',
          passwordHash: hash,
          role: UserRole.admin,
          status: UserStatus.active,
        },
      ],
    });

    // Guest (unauthenticated)
    expect((await request(app).get('/api/me')).status).toBe(401);
    expect((await request(app).get('/api/staff/ping')).status).toBe(401);
    expect((await request(app).get('/api/admin/ping')).status).toBe(401);

    // Member
    const memberAgent = request.agent(app);
    await memberAgent.post('/api/auth/login').send({ email: 'member@test.org', password: 'Pass12345!' });
    expect((await memberAgent.get('/api/me')).status).toBe(200);
    expect((await memberAgent.get('/api/staff/ping')).status).toBe(403);
    expect((await memberAgent.get('/api/admin/ping')).status).toBe(403);

    // Librarian
    const libAgent = request.agent(app);
    await libAgent.post('/api/auth/login').send({ email: 'librarian@test.org', password: 'Pass12345!' });
    expect((await libAgent.get('/api/staff/ping')).status).toBe(200);
    expect((await libAgent.get('/api/admin/ping')).status).toBe(403);

    // Admin
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/login').send({ email: 'admin@test.org', password: 'Pass12345!' });
    expect((await adminAgent.get('/api/staff/ping')).status).toBe(200);
    expect((await adminAgent.get('/api/admin/ping')).status).toBe(200);
  });

  it('rejects cross-origin state-changing requests via CSRF origin check', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_ORIGIN_MISMATCH');
  });

  it('enforces PostgreSQL partial unique index: at most one open loan per copy', async () => {
    const hash = await argon2.hash('Pass12345!');
    const staff = await prisma.user.create({
      data: { name: 'Staff', email: 'staff@idx.org', passwordHash: hash, role: UserRole.librarian },
    });
    const member = await prisma.user.create({
      data: { name: 'Reader', email: 'reader@idx.org', passwordHash: hash, role: UserRole.member },
    });
    const cat = await prisma.category.create({ data: { name: 'IndexTestCat' } });
    const book = await prisma.book.create({
      data: { isbn: '9780000000001', title: 'Index Test Book', categoryId: cat.id },
    });
    const copy = await prisma.copy.create({
      data: { bookId: book.id, barcode: 'IDX-0001', shelfLocation: 'QA1' },
    });

    const dueAt = new Date(Date.now() + 14 * 86400000);
    await prisma.loan.create({
      data: { copyId: copy.id, userId: member.id, issuedBy: staff.id, dueAt },
    });

    await expect(
      prisma.loan.create({
        data: { copyId: copy.id, userId: member.id, issuedBy: staff.id, dueAt },
      }),
    ).rejects.toThrow();
  });

  it('exposes OpenAPI specification at /api/docs.json', async () => {
    const res = await request(app).get('/api/docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/auth/login']).toBeDefined();
    expect(res.body.paths['/me']).toBeDefined();
  });
});
