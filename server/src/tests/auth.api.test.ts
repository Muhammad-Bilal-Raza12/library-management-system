import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { UserRole, UserStatus } from '@prisma/client';
import { createApp } from '../app';
import { prisma } from '../config/prisma';
import { clearTestOutbox, getTestOutbox } from '../utils/email';
import { linkOrCreateGoogleUser } from '../services/googleAuth.service';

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
  await prisma.emailVerificationOtp.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.memberProfile.deleteMany();
  await prisma.user.deleteMany();
}

function extractLatestOtp(email: string): string {
  const matchEmail = getTestOutbox()
    .filter((m) => m.to === email)
    .pop();
  expect(matchEmail, `Expected an email to be sent to ${email}`).toBeTruthy();
  const match = matchEmail!.text.match(/\b(\d{6})\b/);
  expect(match, `Expected a 6-digit OTP in email text: ${matchEmail!.text}`).toBeTruthy();
  return match![1];
}

describe('Phase 1 — Auth, OTP Verification, Password Reset, Google Linking, Session & CSRF', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    clearTestOutbox();
    await resetTestDb();
  });

  afterAll(async () => {
    await resetTestDb();
    await prisma.$disconnect();
  });

  it('registers a member without issuing cookies, hashes 6-digit OTP, blocks unverified login, and verifies OTP', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Hira Nawaz',
      email: 'hira.nawaz@example.org',
      password: 'StrongPassword123!',
      phone: '+92-300-1234567',
    });

    expect(res.status).toBe(201);
    expect(res.body.error).toBeNull();
    expect(res.body.data.verificationRequired).toBe(true);
    expect(res.body.data.email).toBe('hira.nawaz@example.org');
    expect(res.body.data.emailSent).toBe(true);

    // Must NOT issue active auth session cookies before verification (clearCookie sends empty value + 1970 expiry)
    const regCookies = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
    expect(
      regCookies.some(
        (c) =>
          (c.startsWith('access_token=') && !c.startsWith('access_token=;')) ||
          (c.startsWith('refresh_token=') && !c.startsWith('refresh_token=;')),
      ),
    ).toBe(false);

    // OTP must be stored hashed (never plaintext) and expire in ~10 minutes
    const otpCode = extractLatestOtp('hira.nawaz@example.org');
    const otpRow = await prisma.emailVerificationOtp.findFirstOrThrow({
      where: { user: { email: 'hira.nawaz@example.org' } },
      orderBy: { createdAt: 'desc' },
    });
    expect(otpRow.codeHash).not.toBe(otpCode);
    expect(otpRow.codeHash).toMatch(/^[a-f0-9]{64}$/);
    const ttlMinutes = (otpRow.expiresAt.getTime() - otpRow.createdAt.getTime()) / 60000;
    expect(ttlMinutes).toBeGreaterThan(9.5);
    expect(ttlMinutes).toBeLessThanOrEqual(10.1);

    // Unverified account cannot sign in
    const blockedLogin = await request(app).post('/api/auth/login').send({
      email: 'hira.nawaz@example.org',
      password: 'StrongPassword123!',
    });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // Resend cooldown enforced for 60 seconds
    const resendTooSoon = await request(app)
      .post('/api/auth/resend-otp')
      .send({ email: 'hira.nawaz@example.org' });
    expect(resendTooSoon.status).toBe(429);
    expect(resendTooSoon.body.error.code).toBe('OTP_COOLDOWN');

    // Verify with real OTP -> issues httpOnly cookies and activates member card
    const verifyRes = await request(app).post('/api/auth/verify-email').send({
      email: 'hira.nawaz@example.org',
      code: otpCode,
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.emailVerified).toBe(true);
    expect(verifyRes.body.data.user.role).toBe('member');
    expect(verifyRes.body.data.user.passwordHash).toBeUndefined();
    expect(verifyRes.body.data.user.memberProfile.memberNo).toMatch(/^MEM-\d{4}-\d{6}$/);

    const cookies = verifyRes.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(true);
    expect(cookies.some((c) => c.startsWith('refresh_token=') && c.includes('HttpOnly'))).toBe(true);
    expect(cookies.some((c) => c.includes('SameSite=Lax'))).toBe(true);
  });

  it('enforces OTP max 5 attempts, expiry (10 min), and resend after 60s', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Bilal Test',
      email: 'bilal.otp@example.org',
      password: 'StrongPassword123!',
    });

    const realCode = extractLatestOtp('bilal.otp@example.org');
    const wrongCode = realCode === '000000' ? '111111' : '000000';

    for (let i = 0; i < 4; i += 1) {
      const fail = await request(app).post('/api/auth/verify-email').send({
        email: 'bilal.otp@example.org',
        code: wrongCode,
      });
      expect(fail.status).toBe(400);
      expect(fail.body.error.code).toBe('INVALID_OTP');
    }

    // 5th wrong attempt locks the OTP
    const fifthFail = await request(app).post('/api/auth/verify-email').send({
      email: 'bilal.otp@example.org',
      code: wrongCode,
    });
    expect(fifthFail.status).toBe(429);
    expect(fifthFail.body.error.code).toBe('OTP_MAX_ATTEMPTS');

    // Backdate createdAt past 60s so resend succeeds
    await prisma.emailVerificationOtp.updateMany({
      where: { user: { email: 'bilal.otp@example.org' } },
      data: { createdAt: new Date(Date.now() - 65_000) },
    });

    const resendRes = await request(app)
      .post('/api/auth/resend-otp')
      .send({ email: 'bilal.otp@example.org' });
    expect(resendRes.status).toBe(200);
    const secondCode = extractLatestOtp('bilal.otp@example.org');

    // Simulate expired OTP
    await prisma.emailVerificationOtp.updateMany({
      where: { user: { email: 'bilal.otp@example.org' }, consumedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expiredRes = await request(app).post('/api/auth/verify-email').send({
      email: 'bilal.otp@example.org',
      code: secondCode,
    });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error.code).toBe('OTP_EXPIRED');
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

  it('logs in verified users, keeps session via refresh cookie on /auth/session, rotates refresh token, and logs out', async () => {
    const agent = request.agent(app);

    await request(app).post('/api/auth/register').send({
      name: 'Zainab Ali',
      email: 'zainab.ali@example.org',
      password: 'StrongPassword123!',
    });
    const otpCode = extractLatestOtp('zainab.ali@example.org');
    await request(app).post('/api/auth/verify-email').send({
      email: 'zainab.ali@example.org',
      code: otpCode,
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

    // /auth/session works even when access_token cookie is absent/expired (uses refresh_token)
    const refreshOnlySession = await request(app)
      .get('/api/auth/session')
      .set('Cookie', oldRefreshCookie.split(';')[0]);
    expect(refreshOnlySession.status).toBe(200);
    expect(refreshOnlySession.body.data.user.email).toBe('zainab.ali@example.org');

    // Old refresh cookie was rotated, so reusing it fails with 401
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', oldRefreshCookie.split(';')[0]);
    expect(reuseRes.status).toBe(401);

    // Agent re-logs in cleanly
    await agent.post('/api/auth/login').send({
      email: 'zainab.ali@example.org',
      password: 'StrongPassword123!',
    });

    // GET /api/me & PUT /api/me
    const meRes = await agent.get('/api/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('zainab.ali@example.org');

    const updateRes = await agent.put('/api/me').send({
      name: 'Zainab Ali Khan',
      address: '12 Mall Road, Lahore',
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Zainab Ali Khan');
    expect(updateRes.body.data.memberProfile.address).toBe('12 Mall Road, Lahore');

    // Logout clears cookies and revokes session
    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await agent.get('/api/me');
    expect(afterLogoutMe.status).toBe(401);
  });

  it('completes forgot-password (30 min expiry, same message for unknown email, single-use token)', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Omar Farooq',
      email: 'omar.farooq@example.org',
      password: 'OldPassword123!',
    });
    await request(app).post('/api/auth/verify-email').send({
      email: 'omar.farooq@example.org',
      code: extractLatestOtp('omar.farooq@example.org'),
    });

    const unknownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.org' });
    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'omar.farooq@example.org' });

    expect(unknownRes.status).toBe(200);
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.data.message).toBe(unknownRes.body.data.message);

    const resetToken = forgotRes.body.data.resetToken as string;
    expect(resetToken).toBeTruthy();

    // Check 30-minute expiry window in DB
    const tokenRow = await prisma.passwordResetToken.findFirstOrThrow({
      where: { user: { email: 'omar.farooq@example.org' } },
      orderBy: { createdAt: 'desc' },
    });
    const ttlMinutes = (tokenRow.expiresAt.getTime() - tokenRow.createdAt.getTime()) / 60000;
    expect(ttlMinutes).toBeGreaterThan(29.5);
    expect(ttlMinutes).toBeLessThanOrEqual(30.1);

    const resetEmail = getTestOutbox()
      .filter((m) => m.to === 'omar.farooq@example.org' && m.subject.includes('Reset'))
      .pop();
    expect(resetEmail?.text).toContain('/reset-password?token=');
    expect(resetEmail?.text).toContain('30 minutes');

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

  it('handles Google OAuth account creation, verified linking, unverified password removal, and blocks staff auto-link', async () => {
    // 1. New Google user gets member account + library card automatically, no password needed
    const created = await linkOrCreateGoogleUser({
      sub: 'google-sub-new-1',
      email: 'new.reader@gmail.com',
      name: 'New Google Reader',
      emailVerified: true,
    });
    expect(created.user.role).toBe('member');
    expect(created.user.emailVerified).toBe(true);
    expect(created.user.hasPassword).toBe(false);
    expect(created.user.googleLinked).toBe(true);
    expect(created.user.memberProfile?.memberNo).toMatch(/^MEM-\d{4}-\d{6}$/);

    // 2. Existing verified user links cleanly without duplicate or dropping password
    const verifiedHash = await argon2.hash('VerifiedPass123!');
    await prisma.user.create({
      data: {
        name: 'Verified User',
        email: 'verified.link@example.org',
        passwordHash: verifiedHash,
        emailVerifiedAt: new Date(),
        role: UserRole.member,
      },
    });
    const linkedVerified = await linkOrCreateGoogleUser({
      sub: 'google-sub-ver-2',
      email: 'verified.link@example.org',
      name: 'Verified User',
      emailVerified: true,
    });
    expect(linkedVerified.user.hasPassword).toBe(true);
    expect(linkedVerified.user.googleLinked).toBe(true);
    expect(await prisma.user.count({ where: { email: 'verified.link@example.org' } })).toBe(1);

    // 3. Existing unverified member account has old password removed before linking
    const unverifiedHash = await argon2.hash('OldUnverifiedPass123!');
    await prisma.user.create({
      data: {
        name: 'Unverified Member',
        email: 'unverified.link@example.org',
        passwordHash: unverifiedHash,
        emailVerifiedAt: null,
        role: UserRole.member,
      },
    });
    const linkedUnverified = await linkOrCreateGoogleUser({
      sub: 'google-sub-unver-3',
      email: 'unverified.link@example.org',
      name: 'Unverified Member',
      emailVerified: true,
    });
    expect(linkedUnverified.user.emailVerified).toBe(true);
    expect(linkedUnverified.user.hasPassword).toBe(false);
    expect(linkedUnverified.user.googleLinked).toBe(true);
    expect(linkedUnverified.user.memberProfile?.memberNo).toMatch(/^MEM-\d{4}-\d{6}$/);

    // Old password login must fail with USE_GOOGLE_SIGN_IN
    const oldPwLogin = await request(app).post('/api/auth/login').send({
      email: 'unverified.link@example.org',
      password: 'OldUnverifiedPass123!',
    });
    expect(oldPwLogin.status).toBe(401);
    expect(oldPwLogin.body.error.code).toBe('USE_GOOGLE_SIGN_IN');

    // 4. Unverified staff account cannot be linked automatically
    await prisma.user.create({
      data: {
        name: 'Unverified Staff',
        email: 'staff.unverified@alderoaklibrary.org',
        passwordHash: unverifiedHash,
        emailVerifiedAt: null,
        role: UserRole.admin,
      },
    });
    await expect(
      linkOrCreateGoogleUser({
        sub: 'google-sub-staff-4',
        email: 'staff.unverified@alderoaklibrary.org',
        name: 'Attacker',
        emailVerified: true,
      }),
    ).rejects.toMatchObject({ code: 'GOOGLE_STAFF_LINK_BLOCKED' });
  });

  it('enforces role-based access control across guest, member, librarian, and admin', async () => {
    const hash = await argon2.hash('Pass12345!');
    const verifiedAt = new Date();
    await prisma.user.createMany({
      data: [
        {
          name: 'Member User',
          email: 'member@test.org',
          passwordHash: hash,
          emailVerifiedAt: verifiedAt,
          role: UserRole.member,
          status: UserStatus.active,
        },
        {
          name: 'Librarian User',
          email: 'librarian@test.org',
          passwordHash: hash,
          emailVerifiedAt: verifiedAt,
          role: UserRole.librarian,
          status: UserStatus.active,
        },
        {
          name: 'Admin User',
          email: 'admin@test.org',
          passwordHash: hash,
          emailVerifiedAt: verifiedAt,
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
      data: {
        name: 'Staff',
        email: 'staff@idx.org',
        passwordHash: hash,
        emailVerifiedAt: new Date(),
        role: UserRole.librarian,
      },
    });
    const member = await prisma.user.create({
      data: {
        name: 'Reader',
        email: 'reader@idx.org',
        passwordHash: hash,
        emailVerifiedAt: new Date(),
        role: UserRole.member,
      },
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
