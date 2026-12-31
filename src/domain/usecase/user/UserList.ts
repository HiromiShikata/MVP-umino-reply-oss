import type { User } from '../../entity/user/User';
import type { UserRepository } from '../adapter-interface/repository/UserRepository';

export const userList =
  (deps: { readonly userRepository: UserRepository }) =>
  (tenantId: string): Promise<User[]> =>
    deps.userRepository.listByTenant(tenantId);
