import type { CookieOptions } from 'express';
import { env, isProd } from '../config/env.js';

export const REFRESH_COOKIE_NAME = 'rt';

/** Convert "30d" / "12h" / "15m" / "60s" / number → milliseconds. */
export function durationToMs(input: string | number): number {
  if (typeof input === 'number') return input;
  const m = /^(\d+)\s*(ms|s|m|h|d)?$/.exec(input.trim());
  if (!m) throw new Error(`Invalid duration: ${input}`);
  const n = Number(m[1]);
  switch (m[2] ?? 'ms') {
    case 'ms': return n;
    case 's':  return n * 1000;
    case 'm':  return n * 60_000;
    case 'h':  return n * 3_600_000;
    case 'd':  return n * 86_400_000;
    default:   return n;
  }
}

export function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'lax' : 'lax',
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/api/v1/auth',
    maxAge: durationToMs(env.JWT_REFRESH_EXPIRES_IN),
  };
}

export function clearRefreshCookieOptions(): CookieOptions {
  const opts = refreshCookieOptions();
  return { ...opts, maxAge: 0 };
}
