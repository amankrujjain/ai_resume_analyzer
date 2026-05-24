import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Stateless OAuth state token: random nonce + HMAC, base64url-encoded.
 * The state value is stored in a short-lived httpOnly cookie *and* round-tripped
 * to the provider. On callback both must match.
 */
const SECRET = env.JWT_ACCESS_SECRET;

function b64url(buf: Buffer): string {
  return buf.toString('base64url');
}

export function createOAuthState(payload: Record<string, string> = {}): string {
  const nonce = b64url(randomBytes(24));
  const body = b64url(Buffer.from(JSON.stringify({ n: nonce, ...payload, t: Date.now() })));
  const sig = b64url(createHmac('sha256', SECRET).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyOAuthState(
  raw: string | undefined,
  cookieValue: string | undefined,
  maxAgeMs = 10 * 60 * 1000,
): Record<string, unknown> | null {
  if (!raw || !cookieValue) return null;
  if (raw.length !== cookieValue.length) return null;
  if (!timingSafeEqual(Buffer.from(raw), Buffer.from(cookieValue))) return null;

  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  const expected = b64url(createHmac('sha256', SECRET).update(body).digest());
  if (expected.length !== sig.length) return null;
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;

  try {
    const json = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      t?: number;
    };
    if (!json.t || Date.now() - json.t > maxAgeMs) return null;
    return json as Record<string, unknown>;
  } catch {
    return null;
  }
}
