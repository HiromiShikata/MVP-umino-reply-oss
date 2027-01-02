export interface NotificationDestinationDto {
  readonly id: string;
  readonly kind: 'email' | 'slack' | 'teams' | 'google_chat';
  readonly name: string;
  readonly emailAddress: string | null;
  readonly webhookUrlTail: string | null;
  readonly state: 'active' | 'stopped';
  readonly createdAt: string;
}
export interface NotificationDeliveryDto {
  readonly id: string;
  readonly callId: string;
  readonly destinationId: string;
  readonly destinationName: string;
  readonly destinationKind: NotificationDestinationDto['kind'];
  readonly state: 'pending' | 'delivered' | 'failed';
  readonly attemptCount: number;
  readonly failure: string | null;
  readonly callStartedAt: string;
  readonly updatedAt: string;
}
