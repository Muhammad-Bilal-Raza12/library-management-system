import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AppError } from '../utils/response';
import {
  AuthSessionResult,
  generateUniqueMemberNumber,
  issueTokensForUser,
  toPublicUser,
  userDbSelect,
} from './auth.service';

export const OAUTH_STATE_COOKIE_NAME = 'google_oauth_state';
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

interface OAuthStatePayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  nextPath: string | null;
  type: 'google_oauth_state';
}

export function sanitizeNextPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > 300 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n]/.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

function getOAuthClient(): OAuth2Client {
  if (!env.IS_GOOGLE_CONFIGURED || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new AppError(
      503,
      'GOOGLE_AUTH_DISABLED',
      'Google sign-in is not configured on this server yet.',
    );
  }
  return new OAuth2Client({
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: env.GOOGLE_REDIRECT_URI,
  });
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function startGoogleOAuth(rawNext?: unknown): {
  authUrl: string;
  stateCookieToken: string;
} {
  const client = getOAuthClient();
  const state = crypto.randomBytes(24).toString('hex');
  const nonce = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const nextPath = sanitizeNextPath(rawNext);

  const authUrl = client.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256,
    prompt: 'select_account',
  });

  const payload: OAuthStatePayload = {
    state,
    nonce,
    codeVerifier,
    nextPath,
    type: 'google_oauth_state',
  };

  const stateCookieToken = jwt.sign(payload, env.OAUTH_STATE_SECRET, {
    expiresIn: Math.floor(OAUTH_STATE_TTL_MS / 1000),
  });

  return { authUrl, stateCookieToken };
}

export interface VerifiedGoogleProfile {
  sub: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export async function linkOrCreateGoogleUser(
  profile: VerifiedGoogleProfile,
): Promise<AuthSessionResult> {
  if (!profile.emailVerified || !profile.email || !profile.sub) {
    throw new AppError(
      400,
      'GOOGLE_EMAIL_UNVERIFIED',
      'Google did not confirm a verified email address for this account.',
    );
  }

  const normalizedEmail = profile.email.trim().toLowerCase();
  const displayName = (profile.name?.trim() || normalizedEmail.split('@')[0] || 'Library Member').slice(
    0,
    120,
  );
  const now = new Date();

  const existingByGoogle = await prisma.user.findUnique({
    where: { googleId: profile.sub },
    select: userDbSelect,
  });

  if (existingByGoogle) {
    if (!existingByGoogle.emailVerifiedAt) {
      const updated = await prisma.user.update({
        where: { id: existingByGoogle.id },
        data: { emailVerifiedAt: now },
        select: userDbSelect,
      });
      return issueTokensForUser(toPublicUser(updated));
    }
    return issueTokensForUser(toPublicUser(existingByGoogle));
  }

  const existingByEmail = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: userDbSelect,
  });

  if (existingByEmail) {
    if (existingByEmail.googleId && existingByEmail.googleId !== profile.sub) {
      throw new AppError(
        409,
        'GOOGLE_ACCOUNT_MISMATCH',
        'This email address is already linked to a different Google account.',
      );
    }

    if (existingByEmail.emailVerifiedAt) {
      // Existing verified account: link Google ID without duplicating or removing password/role
      const linked = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: { googleId: profile.sub },
        select: userDbSelect,
      });
      return issueTokensForUser(toPublicUser(linked));
    }

    // Safety rule: never let Google OAuth silently take over or grant an unverified staff/admin row
    if (existingByEmail.role !== UserRole.member) {
      throw new AppError(
        403,
        'GOOGLE_STAFF_LINK_BLOCKED',
        'Unverified staff accounts cannot be linked with Google automatically. Contact an administrator.',
      );
    }

    // Existing unverified member account: remove its old password, revoke tokens/OTPs, verify, and link Google
    const memberNo = existingByEmail.memberProfile ? null : await generateUniqueMemberNumber();
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + 1);

    const linked = await prisma.$transaction(async (tx) => {
      await tx.emailVerificationOtp.updateMany({
        where: { userId: existingByEmail.id, consumedAt: null },
        data: { consumedAt: now },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: existingByEmail.id, usedAt: null },
        data: { usedAt: now },
      });
      await tx.refreshToken.updateMany({
        where: { userId: existingByEmail.id, revokedAt: null },
        data: { revokedAt: now },
      });

      return tx.user.update({
        where: { id: existingByEmail.id },
        data: {
          passwordHash: null,
          googleId: profile.sub,
          emailVerifiedAt: now,
          ...(memberNo
            ? {
                memberProfile: {
                  create: {
                    memberNo,
                    membershipExpiry: expiry,
                  },
                },
              }
            : {}),
        },
        select: userDbSelect,
      });
    });

    return issueTokensForUser(toPublicUser(linked));
  }

  // Brand-new Google user: always create a member account with an auto-generated library card
  const memberNo = await generateUniqueMemberNumber();
  const membershipExpiry = new Date();
  membershipExpiry.setFullYear(membershipExpiry.getFullYear() + 1);

  const created = await prisma.user.create({
    data: {
      name: displayName,
      email: normalizedEmail,
      passwordHash: null,
      googleId: profile.sub,
      emailVerifiedAt: now,
      role: UserRole.member,
      status: UserStatus.active,
      memberProfile: {
        create: {
          memberNo,
          membershipExpiry,
        },
      },
    },
    select: userDbSelect,
  });

  return issueTokensForUser(toPublicUser(created));
}

export async function completeGoogleOAuthCallback(input: {
  code: string;
  state: string;
  stateCookieToken: string | undefined;
}): Promise<{ session: AuthSessionResult; nextPath: string | null }> {
  if (!input.stateCookieToken) {
    throw new AppError(
      400,
      'GOOGLE_STATE_MISSING',
      'Google sign-in session expired or cookies were blocked. Please try again.',
    );
  }

  let stored: OAuthStatePayload;
  try {
    stored = jwt.verify(input.stateCookieToken, env.OAUTH_STATE_SECRET) as OAuthStatePayload;
  } catch {
    throw new AppError(
      400,
      'GOOGLE_STATE_EXPIRED',
      'Google sign-in request expired. Please try again.',
    );
  }

  if (
    stored.type !== 'google_oauth_state' ||
    !safeEqualString(stored.state, input.state)
  ) {
    throw new AppError(
      400,
      'GOOGLE_STATE_MISMATCH',
      'Google sign-in could not be verified. Please try again.',
    );
  }

  const client = getOAuthClient();
  const { tokens } = await client.getToken({
    code: input.code,
    codeVerifier: stored.codeVerifier,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
  });

  if (!tokens.id_token) {
    throw new AppError(
      400,
      'GOOGLE_TOKEN_MISSING',
      'Google did not return a valid identity token. Please try again.',
    );
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: env.GOOGLE_CLIENT_ID,
  });

  const idPayload = ticket.getPayload();
  if (!idPayload || !idPayload.sub || !idPayload.email) {
    throw new AppError(
      400,
      'GOOGLE_PROFILE_INVALID',
      'Google did not return required account details.',
    );
  }

  if (!idPayload.nonce || !safeEqualString(idPayload.nonce, stored.nonce)) {
    throw new AppError(
      400,
      'GOOGLE_NONCE_MISMATCH',
      'Google sign-in response could not be verified. Please try again.',
    );
  }

  const session = await linkOrCreateGoogleUser({
    sub: idPayload.sub,
    email: idPayload.email,
    name: idPayload.name ?? idPayload.email.split('@')[0],
    emailVerified: Boolean(idPayload.email_verified),
  });

  return { session, nextPath: stored.nextPath };
}
