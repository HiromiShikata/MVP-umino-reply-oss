import type { Session } from '../../../entity/session/Session';
import type { User } from '../../../entity/user/User';

export interface SessionRepository {
  insert(session: Session): Promise<void>;
  findActiveUserByTokenHash(tokenHash: string, nowIso: string): Promise<User | null>;
  deleteByTokenHash(tokenHash: string): Promise<void>;
  deleteByUserId(userId: string): Promise<void>;
  deleteOthersByUserId(userId: string, keptTokenHash: string): Promise<void>;
}
