export interface NotificationSenderPort {
  send(input: { url: string; text: string; fetch: typeof fetch }): Promise<void>;
}
