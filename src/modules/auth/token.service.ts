import type { Session } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { hashToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt.js';
import { durationToMs } from '../../utils/cookies.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';

export interface IssueRefreshContext {
  userId: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  /** When rotating, link the previous session id here. */
  replacesSessionId?: string;
}

export interface IssuedRefresh {
  token: string;
  session: Session;
}

/**
 * Refresh-token lifecycle (rotation):
 *
 * 1. `issue()` creates a Session row keyed by SHA-256(token) and signs a JWT
 *    whose `sid` claim is the session id.
 * 2. `rotate()` verifies an inbound refresh token, marks the old session
 *    revoked, and issues a fresh one linked via `replacedById`. Replay of a
 *    revoked token revokes the whole chain (token-theft mitigation).
 * 3. `revoke()` / `revokeAllForUser()` invalidate sessions for logout flows.
 */
export const tokenService = {
  async issue(ctx: IssueRefreshContext): Promise<IssuedRefresh> {
    const session = await prisma.session.create({
      data: {
        userId: ctx.userId,
        refreshTokenHash: 'pending',
        userAgent: ctx.userAgent ?? null,
        ipAddress: ctx.ipAddress ?? null,
        expiresAt: new Date(Date.now() + durationToMs(env.JWT_REFRESH_EXPIRES_IN)),
        replacedById: ctx.replacesSessionId ?? null,
      },
    });
    const token = signRefreshToken({ sub: ctx.userId, sid: session.id });
    const refreshTokenHash = hashToken(token);
    const updated = await prisma.session.update({
      where: { id: session.id },
      data: { refreshTokenHash },
    });
    return { token, session: updated };
  },

  async rotate(rawToken: string, ctx: Omit<IssueRefreshContext, 'userId'>): Promise<IssuedRefresh> {
    const claims = verifyRefreshToken(rawToken);
    const tokenHash = hashToken(rawToken);

    const session = await prisma.session.findUnique({ where: { id: claims.sid } });
    if (!session || session.userId !== claims.sub) {
      throw ApiError.unauthorized('Session not found', ERROR_CODES.REFRESH_REVOKED);
    }
    if (session.revokedAt) {
      // Reuse detected → revoke entire chain for this user as a safety net.
      await prisma.session.updateMany({
        where: { userId: session.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw ApiError.unauthorized('Refresh token reuse detected', ERROR_CODES.REFRESH_REVOKED);
    }
    if (session.refreshTokenHash !== tokenHash) {
      throw ApiError.unauthorized('Refresh token mismatch', ERROR_CODES.TOKEN_INVALID);
    }
    if (session.expiresAt.getTime() < Date.now()) {
      throw ApiError.unauthorized('Refresh token expired', ERROR_CODES.TOKEN_EXPIRED);
    }

    // Mark current session as revoked, then issue a new one chained via replacedById.
    await prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    return this.issue({
      userId: session.userId,
      userAgent: ctx.userAgent,
      ipAddress: ctx.ipAddress,
      replacesSessionId: session.id,
    });
  },

  async revoke(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    try {
      const claims = verifyRefreshToken(rawToken);
      await prisma.session.updateMany({
        where: { id: claims.sid, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      // Silently ignore invalid tokens on logout.
    }
  },

  async revokeAllForUser(userId: string): Promise<number> {
    const res = await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return res.count;
  },
};
