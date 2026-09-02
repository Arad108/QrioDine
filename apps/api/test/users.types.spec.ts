import { describe, expect, it } from 'vitest';
import {
  isPlatformWideUserAccess,
  normalizeEmail,
  toSafeUser,
} from '../src/modules/users/users.types';
import { UserRole } from '@prisma/client';

describe('users.types', () => {
  it('normalizeEmail trims and lowercases', () => {
    expect(normalizeEmail('  Admin@DineLy.dev  ')).toBe('admin@dinely.dev');
  });

  it('toSafeUser strips passwordHash', () => {
    const safe = toSafeUser({
      id: '1',
      email: 'a@b.com',
      passwordHash: 'secret-hash',
      role: UserRole.SUPER_ADMIN,
      firstName: null,
      lastName: null,
      phone: null,
      isActive: true,
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    });

    expect(safe).not.toHaveProperty('passwordHash');
    expect(safe.email).toBe('a@b.com');
  });

  it('isPlatformWideUserAccess is true only for SUPER_ADMIN', () => {
    expect(isPlatformWideUserAccess(UserRole.SUPER_ADMIN)).toBe(true);
    expect(isPlatformWideUserAccess(UserRole.RESTAURANT_OWNER)).toBe(false);
    expect(isPlatformWideUserAccess(UserRole.RESTAURANT_STAFF)).toBe(false);
  });
});
