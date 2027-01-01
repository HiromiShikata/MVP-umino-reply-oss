import type { SignInFailure } from '../../../entity/sign-in-failure/SignInFailure';

export interface SignInFailureRepository {
  insert(failure: SignInFailure): Promise<void>;
  listByEmailSince(email: string, sinceIso: string): Promise<SignInFailure[]>;
  deleteById(id: string): Promise<void>;
  deleteByEmailAndClientAddress(email: string, clientAddress: string): Promise<void>;
  deleteOccurredBefore(email: string, beforeIso: string): Promise<void>;
}
