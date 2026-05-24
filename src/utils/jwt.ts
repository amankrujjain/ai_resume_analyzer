import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

export interface AccessTokenClaims extends JwtPayload {
  sub: string; // userId
  email: string;
  role: 'USER' | 'ADMIN';
  type: 'access';
}

export interface RefreshTokenClaims extends JwtPayload {
  sub: string; // userId
  sid: string; // sessionId
  type: 'refresh';
}

const ACCESS_OPTS: SignOptions = {
  expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  issuer: env.APP_NAME,
};
const REFRESH_OPTS: SignOptions = {
  expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  issuer: env.APP_NAME,
};

export function signAccessToken(payload: Omit<AccessTokenClaims, 'type' | 'iat' | 'exp'>): string {
  return jwt.sign({ ...payload, type: 'access' }, env.JWT_ACCESS_SECRET, ACCESS_OPTS);
}

export function signRefreshToken(
  payload: Omit<RefreshTokenClaims, 'type' | 'iat' | 'exp'>,
): string {
  return jwt.sign({ ...payload, type: 'refresh' }, env.JWT_REFRESH_SECRET, REFRESH_OPTS);
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenClaims;
    if (decoded.type !== 'access') {
      throw ApiError.unauthorized('Invalid token type', ERROR_CODES.TOKEN_INVALID);
    }
    return decoded;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw ApiError.unauthorized('Access token expired', ERROR_CODES.TOKEN_EXPIRED);
    }
    if (err instanceof jwt.JsonWebTokenError) {
      throw ApiError.unauthorized('Invalid access token', ERROR_CODES.TOKEN_INVALID);
    }
    throw err;
  }
}

export function verifyRefreshToken(token: string): RefreshTokenClaims {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenClaims;
    if (decoded.type !== 'refresh') {
      throw ApiError.unauthorized('Invalid token type', ERROR_CODES.TOKEN_INVALID);
    }
    return decoded;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw ApiError.unauthorized('Refresh token expired', ERROR_CODES.TOKEN_EXPIRED);
    }
    if (err instanceof jwt.JsonWebTokenError) {
      throw ApiError.unauthorized('Invalid refresh token', ERROR_CODES.TOKEN_INVALID);
    }
    throw err;
  }
}

/** Stable SHA-256 hash for storing refresh tokens at rest. */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Cryptographically random URL-safe token (for password reset / email verify). */
export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}
