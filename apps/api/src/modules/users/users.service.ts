import { Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CreateUserDto } from './dto/create-user.dto';
import { UsersRepository } from './users.repository';
import {
  CreateUserInput,
  SafeUser,
  isPlatformWideUserAccess,
  toSafeUser,
} from './users.types';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async findByEmail(email: string): Promise<SafeUser | null> {
    const user = await this.usersRepository.findByEmail(email);
    return user ? toSafeUser(user) : null;
  }

  async findById(id: string): Promise<SafeUser | null> {
    const user = await this.usersRepository.findById(id);
    return user ? toSafeUser(user) : null;
  }

  /**
   * Returns a user only when they belong to the given restaurant via staff membership.
   * SUPER_ADMIN callers should use {@link findById} instead (platform-wide access).
   */
  async findByIdForRestaurant(
    restaurantId: string,
    userId: string,
    callerRole: UserRole,
  ): Promise<SafeUser | null> {
    if (isPlatformWideUserAccess(callerRole)) {
      const user = await this.usersRepository.findById(userId);
      return user ? toSafeUser(user) : null;
    }

    const user = await this.usersRepository.findByIdForRestaurant(
      restaurantId,
      userId,
    );
    return user ? toSafeUser(user) : null;
  }

  async findStaffByRestaurant(restaurantId: string): Promise<SafeUser[]> {
    const users = await this.usersRepository.findStaffByRestaurant(restaurantId);
    return users.map(toSafeUser);
  }

  async createUser(dto: CreateUserDto | CreateUserInput): Promise<SafeUser> {
    const user = await this.usersRepository.createUser(dto);
    return toSafeUser(user);
  }

  async updateLastLogin(id: string): Promise<SafeUser> {
    const user = await this.usersRepository.updateLastLogin(id);
    return toSafeUser(user);
  }

  /**
   * Platform admin listing — caller must verify SUPER_ADMIN before invoking.
   */
  async listPlatformUsers(options?: {
    role?: UserRole;
    limit?: number;
  }): Promise<SafeUser[]> {
    const users = await this.usersRepository.findAllPlatformUsers(options);
    return users.map(toSafeUser);
  }
}
