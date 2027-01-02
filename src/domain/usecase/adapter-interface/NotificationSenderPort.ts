export interface NotificationSenderPort {
  send(input: { url: string; text: string; fetch: typeof fetch }): Promise<void>;
}

export interface NotificationWebhookCryptoPort {
  decrypt(secret: string, encryptedValue: string): Promise<string>;
}
