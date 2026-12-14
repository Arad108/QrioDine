import { randomBytes } from 'node:crypto';

/** Accepts anything we could have issued; rejects junk before it reaches the database. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,100}$/;

/**
 * 192 bits from the OS CSPRNG as 32 URL-safe characters. Short on purpose: a shorter
 * URL means a less dense QR, which scans faster from a table card.
 *
 * Stored in plain text, unlike refresh tokens: it is printed in public, grants only
 * menu access, and owners must be able to download the same QR again.
 */
export function generateQrToken(): string {
  return randomBytes(24).toString('base64url');
}

export function isQrTokenShaped(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}
