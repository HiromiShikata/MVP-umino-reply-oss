export const ABSENT_ACCOUNT_PASSWORD_HASH = 'absent-account';

export interface PasswordHasherPort {
  hash(password: string): Promise<string>;
  verify(password: string, passwordHash: string): Promise<boolean>;
}
