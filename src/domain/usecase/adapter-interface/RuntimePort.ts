export interface RuntimePort {
  nowIso(): string;
  newId(): string;
  newSecret(): string;
  hashSecret(secret: string): Promise<string>;
}
