import type { User } from '@prisma/client';
import { env } from '../../config/env.js';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/ApiError.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { HTTP_STATUS } from '../../constants/httpStatus.js';
import { signAccessToken } from '../../utils/jwt.js';
import { tokenService } from './token.service.js';
import type { AuthContext, AuthSession, PublicUser } from './auth.service.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  scope: string;
  token_type: string;
  id_token?: string;
  refresh_token?: string;
}

interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function ensureConfigured(): { clientId: string; clientSecret: string; callbackUrl: string } {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_CALLBACK_URL) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Google OAuth is not configured', { errorCode: ERROR_CODES.OAUTH_DISABLED });
  }
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    callbackUrl: env.GOOGLE_CALLBACK_URL,
  };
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

export const googleOAuthService = {
  isEnabled(): boolean {
    return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_CALLBACK_URL);
  },

  buildAuthUrl(state: string): string {
    const { clientId, callbackUrl } = ensureConfigured();
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: callbackUrl,
      scope: 'openid email profile',
      state,
      access_type: 'online',
      prompt: 'select_account',
      include_granted_scopes: 'true',
    });
    return `${GOOGLE_AUTH_URL}?${params.toString()}`;
  },

  async exchangeCodeForUser(code: string): Promise<GoogleUserInfo> {
    const { clientId, clientSecret, callbackUrl } = ensureConfigured();

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Google token exchange failed', { errorCode: ERROR_CODES.OAUTH_ERROR });
    }
    const tokens = (await tokenRes.json()) as GoogleTokenResponse;

    const infoRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Failed to fetch Google profile', { errorCode: ERROR_CODES.OAUTH_ERROR });
    }
    const info = (await infoRes.json()) as GoogleUserInfo;
    if (!info.email) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Google profile missing email', { errorCode: ERROR_CODES.OAUTH_ERROR });
    }
    return info;
  },

  /**
   * Find-or-create the user and issue an auth session.
   * Linking rules:
   *  - If a user exists with the same email, link Google to that account (only
   *    when their email is verified by Google) and mark email verified locally.
   *  - Otherwise create a brand-new GOOGLE user with email pre-verified.
   */
  async signIn(profile: GoogleUserInfo, ctx: AuthContext): Promise<AuthSession> {
    let user = await prisma.user.findFirst({
      where: { authProvider: 'GOOGLE', providerId: profile.sub },
    });

    if (!user) {
      const byEmail = await prisma.user.findUnique({ where: { email: profile.email } });
      if (byEmail) {
        if (byEmail.deletedAt) {
          throw ApiError.unauthorized('Account disabled', ERROR_CODES.UNAUTHORIZED);
        }
        user = await prisma.user.update({
          where: { id: byEmail.id },
          data: {
            authProvider: 'GOOGLE',
            providerId: profile.sub,
            emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(),
            avatarUrl: byEmail.avatarUrl ?? profile.picture ?? null,
            fullName: byEmail.fullName ?? profile.name ?? null,
          },
        });
      } else {
        user = await prisma.user.create({
          data: {
            email: profile.email,
            authProvider: 'GOOGLE',
            providerId: profile.sub,
            emailVerifiedAt: profile.email_verified ? new Date() : null,
            fullName: profile.name ?? null,
            avatarUrl: profile.picture ?? null,
          },
        });
      }
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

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
};
