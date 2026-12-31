export type WebWidgetAcceptingState = 'accepting' | 'paused';

export interface WebWidget {
  readonly id: string;
  readonly tenantId: string;
  readonly organizationId: string | null;
  readonly siteCode: string;
  readonly allowedOrigins: readonly string[];
  readonly acceptingState: WebWidgetAcceptingState;
}
