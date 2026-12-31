export interface Session {
  readonly tokenHash: string;
  readonly userId: string;
  readonly expiresAt: string;
  readonly createdAt: string;
}
