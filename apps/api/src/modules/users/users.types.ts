import { User, UserRole } from '@prisma/client';

/** User fields safe to expose from service layer — never includes passwordHash. */
export type SafeUser = Omit<User, 'passwordHash'>;

export interface CreateUserInput {
  email: string;
  password: string;
  role: UserRole;
  firstName?: string;
  lastName?: string;
  phone?: string;
  isActive?: boolean;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function toSafeUser(user: User): SafeUser {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

/** Whether the caller may use unscoped user lookups (platform-wide). */
export function isPlatformWideUserAccess(role: UserRole): boolean {
  return role === UserRole.SUPER_ADMIN;
}
