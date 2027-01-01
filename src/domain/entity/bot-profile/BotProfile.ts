export interface BotProfile {
  readonly tenantId: string;
  readonly botName: string;
  readonly companyName: string;
  readonly iconDataUrl: string | null;
  readonly accentColor: string;
  readonly firstGreeting: string;
}
