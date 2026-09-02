import 'reflect-metadata';
import { UserRole } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersRepository } from '../src/modules/users/users.repository';
import { UsersService } from '../src/modules/users/users.service';

const mockUser = {
  id: 'user-1',
  email: 'owner@test.dinely.local',
  passwordHash: '$2b$12$hash',
  role: UserRole.RESTAURANT_OWNER,
  firstName: 'Test',
  lastName: 'Owner',
  phone: null,
  isActive: true,
  emailVerifiedAt: null,
  lastLoginAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
};

describe('UsersService', () => {
  let service: UsersService;
  let repository: {
    findByEmail: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    findByIdForRestaurant: ReturnType<typeof vi.fn>;
    findStaffByRestaurant: ReturnType<typeof vi.fn>;
    createUser: ReturnType<typeof vi.fn>;
    updateLastLogin: ReturnType<typeof vi.fn>;
    findAllPlatformUsers: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    repository = {
      findByEmail: vi.fn(),
      findById: vi.fn(),
      findByIdForRestaurant: vi.fn(),
      findStaffByRestaurant: vi.fn(),
      createUser: vi.fn(),
      updateLastLogin: vi.fn(),
      findAllPlatformUsers: vi.fn(),
    };
    service = new UsersService(repository as unknown as UsersRepository);
  });

  it('findByEmail never returns passwordHash', async () => {
    repository.findByEmail.mockResolvedValue(mockUser);

    const result = await service.findByEmail('owner@test.dinely.local');

    expect(result).toBeTruthy();
    expect(result).not.toHaveProperty('passwordHash');
    expect(result?.email).toBe(mockUser.email);
  });

  it('createUser never returns passwordHash', async () => {
    repository.createUser.mockResolvedValue(mockUser);

    const result = await service.createUser({
      email: 'new@test.dinely.local',
      password: 'SecurePass123',
      role: UserRole.RESTAURANT_STAFF,
    });

    expect(result).not.toHaveProperty('passwordHash');
  });

  it('findByIdForRestaurant uses tenant-scoped lookup for restaurant users', async () => {
    repository.findByIdForRestaurant.mockResolvedValue(mockUser);

    await service.findByIdForRestaurant(
      'rest-1',
      'user-1',
      UserRole.RESTAURANT_STAFF,
    );

    expect(repository.findByIdForRestaurant).toHaveBeenCalledWith(
      'rest-1',
      'user-1',
    );
    expect(repository.findById).not.toHaveBeenCalled();
  });

  it('findByIdForRestaurant allows SUPER_ADMIN platform-wide lookup', async () => {
    repository.findById.mockResolvedValue(mockUser);

    const result = await service.findByIdForRestaurant(
      'rest-other',
      'user-1',
      UserRole.SUPER_ADMIN,
    );

    expect(repository.findById).toHaveBeenCalledWith('user-1');
    expect(repository.findByIdForRestaurant).not.toHaveBeenCalled();
    expect(result?.id).toBe('user-1');
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('updateLastLogin returns SafeUser without passwordHash', async () => {
    repository.updateLastLogin.mockResolvedValue({
      ...mockUser,
      lastLoginAt: new Date(),
    });

    const result = await service.updateLastLogin('user-1');

    expect(result).not.toHaveProperty('passwordHash');
    expect(result.lastLoginAt).toBeTruthy();
  });
});
