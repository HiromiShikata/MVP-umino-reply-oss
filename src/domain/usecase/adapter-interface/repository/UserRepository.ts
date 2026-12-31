import type { User, UserCredential } from '../../../entity/user/User';

export interface UserRepository {
  findById(userId: string): Promise<User | null>;
  findCredentialByEmail(email: string): Promise<UserCredential | null>;
  listByTenant(tenantId: string): Promise<User[]>;
  insert(user: User, passwordHash: string): Promise<void>;
  updateProfile(userId: string, displayName: string, email: string): Promise<void>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
  update(userId: string, roleId: string, status: User['status']): Promise<void>;
  countActiveOwners(tenantId: string): Promise<number>;
  findByEmail(email: string): Promise<User | null>;
}
