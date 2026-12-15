import { randomInt } from 'node:crypto';

// No look-alikes (0/O, 1/l/I): these are read out or copied by hand.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** One-time password shown once to whoever creates the account. ~81 bits. */
export function generateTemporaryPassword(): string {
  return Array.from({ length: 14 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}
