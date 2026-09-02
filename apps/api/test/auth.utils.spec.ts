import { describe, expect, it } from 'vitest';
import { parseDurationMs, addDuration } from '../src/common/utils/duration.util';
import { hashToken, generateOpaqueToken } from '../src/common/utils/hash.util';

describe('auth utilities', () => {
  it('parseDurationMs matches AUTH.md token lifetimes', () => {
    expect(parseDurationMs('15m')).toBe(15 * 60 * 1000);
    expect(parseDurationMs('7d')).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('addDuration computes refresh token expiry', () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    const end = addDuration(start, '7d');
    expect(end.toISOString()).toBe('2026-01-08T00:00:00.000Z');
  });

  it('hashToken produces stable SHA-256 hex for refresh persistence', () => {
    const raw = generateOpaqueToken();
    expect(raw).toHaveLength(64);
    expect(hashToken(raw)).toHaveLength(64);
    expect(hashToken(raw)).toBe(hashToken(raw));
  });
});
