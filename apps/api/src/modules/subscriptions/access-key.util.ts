import { randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const GROUPS = 4;
const GROUP_LENGTH = 5;

/** e.g. QRIO-7KMPX-… About 99 bits; only its hash is stored. */
export function generateAccessKey(): string {
  const groups = Array.from({ length: GROUPS }, () =>
    Array.from({ length: GROUP_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''),
  );
  return ['QRIO', ...groups].join('-');
}

export const normalizeAccessKey = (key: string): string => key.replace(/\s+/g, '').toUpperCase();

/** Enough to recognise a key in a list, not enough to use it. */
export const maskAccessKey = (key: string): string => `QRIO-…-${key.slice(-GROUP_LENGTH)}`;
