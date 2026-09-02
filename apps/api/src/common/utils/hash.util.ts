import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';

/** AUTH.md — bcrypt cost factor 12. */
export const BCRYPT_COST = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function comparePassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Returns true when hash uses the configured bcrypt cost factor. */
export function isBcryptCost12(hash: string): boolean {
  return /^\$2[aby]\$12\$/.test(hash);
}

/** Opaque refresh/reset token (64 hex chars). */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('hex');
}

/** SHA-256 hex digest for server-side token storage (DATABASE.md). */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}
