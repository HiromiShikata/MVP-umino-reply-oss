export type NotificationDestinationKind = 'email' | 'slack' | 'teams' | 'google_chat';
export type NotificationDestinationState = 'active' | 'stopped';

export interface NotificationDestination {
  readonly id: string;
  readonly tenantId: string;
  readonly kind: NotificationDestinationKind;
  readonly name: string;
  readonly emailAddress: string | null;
  readonly webhookUrlTail: string | null;
  readonly state: NotificationDestinationState;
  readonly createdAt: string;
}
