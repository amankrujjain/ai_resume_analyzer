import type { User } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { hashToken, randomToken, signAccessToken } from '../../utils/jwt.js';
import { tokenService } from './token.service.js';
import { emailService } from './email.service.js';
import type {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './auth.schemas.js';

export interface AuthContext {
  userAgent?: string | null;
  ipAddress?: string | null;
}

export interface PublicUser {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  role: 'USER' | 'ADMIN';
  emailVerified: boolean;
}

export interface AuthSession {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

function toPublic(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    role: user.role,
    emailVerified: Boolean(user.emailVerifiedAt),
  };
}

const RESET_TTL_MS = 60 * 60 * 1000;          // 1 hour
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;    // 24 hours

export const authService = {
  async register(dto: RegisterDto, ctx: AuthContext): Promise<AuthSession> {
    const existing = await prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw ApiError.conflict('Email already registered', ERROR_CODES.EMAIL_ALREADY_EXISTS);
    }

    const passwordHash = await hashPassword(dto.password);
    const user = await prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        authProvider: 'LOCAL',
      },
    });

    // Fire verification email (non-blocking semantics — but awaited so test envs see logs).
    await this._issueAndSendVerification(user.id, user.email);

    return this._issueSession(user, ctx);
  },

  async login(dto: LoginDto, ctx: AuthContext): Promise<AuthSession> {
    const user = await prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.passwordHash) {
      // Avoid leaking which half is wrong.
      throw ApiError.unauthorized('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }
    if (user.deletedAt) {
      throw ApiError.unauthorized('Account disabled', ERROR_CODES.UNAUTHORIZED);
    }
    const ok = await verifyPassword(dto.password, user.passwordHash);
    if (!ok) {
      throw ApiError.unauthorized('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this._issueSession(user, ctx);
  },

  async refresh(
    rawToken: string | undefined,
    ctx: AuthContext,
  ): Promise<{ accessToken: string; refreshToken: string; user: PublicUser }> {
    if (!rawToken) {
      throw ApiError.unauthorized('Missing refresh token', ERROR_CODES.UNAUTHORIZED);
    }
    const issued = await tokenService.rotate(rawToken, ctx);
    const user = await prisma.user.findUnique({ where: { id: issued.session.userId } });
    if (!user || user.deletedAt) {
      throw ApiError.unauthorized('Account unavailable', ERROR_CODES.UNAUTHORIZED);
    }
    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    return { accessToken, refreshToken: issued.token, user: toPublic(user) };
  },

  async logout(rawToken: string | undefined): Promise<void> {
    await tokenService.revoke(rawToken);
  },

  async logoutAll(userId: string): Promise<number> {
    return tokenService.revokeAllForUser(userId);
  },

  async me(userId: string): Promise<PublicUser> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw ApiError.notFound('User not found');
    return toPublic(user);
  },

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email: dto.email } });
    // Always behave the same way to avoid email enumeration.
    if (!user || user.deletedAt) return;

    const raw = randomToken(32);
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      },
    });
    await emailService.sendPasswordResetEmail(user.email, raw);
  },

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const tokenHash = hashToken(dto.token);
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw ApiError.badRequest('Invalid or expired reset token');
    }
    const passwordHash = await hashPassword(dto.password);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      // Revoke all sessions: force re-login everywhere.
      prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  },

  async verifyEmail(dto: VerifyEmailDto): Promise<void> {
    const tokenHash = hashToken(dto.token);
    const record = await prisma.emailVerificationToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      throw ApiError.badRequest('Invalid or expired verification token');
    }
    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      }),
      prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);
  },

  async resendVerification(email: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt || user.deletedAt) return;
    await this._issueAndSendVerification(user.id, user.email);
  },

  // ---- internals ----

  async _issueSession(user: User, ctx: AuthContext): Promise<AuthSession> {
    const issued = await tokenService.issue({
      userId: user.id,
      userAgent: ctx.userAgent,
      ipAddress: ctx.ipAddress,
    });
    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    return { user: toPublic(user), accessToken, refreshToken: issued.token };
  },

  async _issueAndSendVerification(userId: string, email: string): Promise<void> {
    const raw = randomToken(32);
    await prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
      },
    });
    await emailService.sendVerificationEmail(email, raw);
  },
};
