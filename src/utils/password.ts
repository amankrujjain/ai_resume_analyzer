import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

/** Async constant-time hash. */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

/** Returns true on match. Safe against timing attacks (bcrypt internal). */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
