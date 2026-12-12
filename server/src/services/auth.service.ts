import crypto from 'crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AppError } from '../utils/response';
import { sendEmail } from '../utils/email';

const ACCESS_TTL_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
  memberProfile: {
    memberNo: string;
    phone: string | null;
    address: string | null;
    joinedOn: Date;
    membershipExpiry: Date;
  } | null;
}

export interface AuthSessionResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

const userPublicSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
  memberProfile: {
    select: {
      memberNo: true,
      phone: true,
      address: true,
      joinedOn: true,
      membershipExpiry: true,
    },
  },
} as const;

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signAccessToken(userId: string, role: UserRole): string {
  return jwt.sign({ sub: userId, role, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: Math.floor(ACCESS_TTL_MS / 1000),
  });
}

export function signRefreshToken(userId: string): string {
  return jwt.sign(
    { sub: userId, type: 'refresh', jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    { expiresIn: Math.floor(REFRESH_TTL_MS / 1000) },
  );
}

async function generateMemberNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  return `MEM-${year}-${suffix}`;
}

async function issueTokensForUser(user: PublicUser): Promise<AuthSessionResult> {
  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = signRefreshToken(user.id);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  return { user, accessToken, refreshToken };
}

export async function registerMember(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  address?: string;
}): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email address already exists.');
  }

  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const memberNo = await generateMemberNumber();
  const membershipExpiry = new Date();
  membershipExpiry.setFullYear(membershipExpiry.getFullYear() + 1);

  const user = await prisma.user.create({
    data: {
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: UserRole.member,
      status: UserStatus.active,
      memberProfile: {
        create: {
          memberNo,
          phone: input.phone?.trim() || null,
          address: input.address?.trim() || null,
          membershipExpiry,
        },
      },
    },
    select: userPublicSelect,
  });

  return issueTokensForUser(user);
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const userRecord = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      memberProfile: {
        select: {
          memberNo: true,
          phone: true,
          address: true,
          joinedOn: true,
          membershipExpiry: true,
        },
      },
    },
  });

  if (!userRecord) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email address or password.');
  }

  const valid = await argon2.verify(userRecord.passwordHash, input.password);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email address or password.');
  }

  const publicUser: PublicUser = {
    id: userRecord.id,
    name: userRecord.name,
    email: userRecord.email,
    role: userRecord.role,
    status: userRecord.status,
    createdAt: userRecord.createdAt,
    memberProfile: userRecord.memberProfile,
  };

  return issueTokensForUser(publicUser);
}

export async function refreshSession(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
  if (!rawRefreshToken) {
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token is missing. Please log in again.');
  }

  let payload: { sub?: string; type?: string };
  try {
    payload = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET) as {
      sub?: string;
      type?: string;
    };
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token is invalid or expired.');
  }

  if (payload.type !== 'refresh' || !payload.sub) {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid refresh token.');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token has been revoked or expired.');
  }

  // Rotate refresh token: revoke the old one
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: userPublicSelect,
  });

  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists.');
  }

  return issueTokensForUser(user);
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPasswordReset(email: string): Promise<{ resetToken?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, name: true, email: true },
  });

  // Do not reveal whether the email exists
  if (!user) {
    return {};
  }

  // Invalidate any prior unused tokens for this user
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  const resetUrl = `${env.CLIENT_ORIGIN}/reset-password?token=${rawToken}`;
  await sendEmail({
    to: user.email,
    subject: 'Reset your Alder & Oak Municipal Library password',
    text: [
      `Hello ${user.name},`,
      '',
      'We received a request to reset your library account password.',
      `Use this one-time link within 1 hour: ${resetUrl}`,
      '',
      'If you did not request a password reset, you can safely ignore this message.',
    ].join('\n'),
  });

  // Expose token only in automated test environment for verification without SMTP
  return env.NODE_ENV === 'test' ? { resetToken: rawToken } : {};
}

export async function resetPassword(input: { token: string; newPassword: string }): Promise<void> {
  const tokenHash = hashToken(input.token);
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(
      400,
      'INVALID_RESET_TOKEN',
      'This password reset link is invalid or has expired.',
    );
  }

  const passwordHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
}

export async function getUserProfile(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: userPublicSelect,
  });

  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User profile not found.');
  }

  return user;
}

export async function updateUserProfile(
  userId: string,
  input: { name?: string; phone?: string | null; address?: string | null },
): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    include: { memberProfile: true },
  });

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'User profile not found.');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(existing.memberProfile && (input.phone !== undefined || input.address !== undefined)
        ? {
            memberProfile: {
              update: {
                ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
                ...(input.address !== undefined ? { address: input.address?.trim() || null } : {}),
              },
            },
          }
        : {}),
    },
    select: userPublicSelect,
  });

  return updated;
}

export const cookieConfig = {
  accessMaxAgeMs: ACCESS_TTL_MS,
  refreshMaxAgeMs: REFRESH_TTL_MS,
};
