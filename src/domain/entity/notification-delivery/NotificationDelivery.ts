export type NotificationDeliveryState = 'pending' | 'delivered' | 'failed';

export interface NotificationDelivery {
  readonly id: string;
  readonly tenantId: string;
  readonly inquiryCallId: string;
  readonly destinationId: string;
  readonly state: NotificationDeliveryState;
  readonly attemptCount: number;
  readonly nextAttemptAt: string | null;
  readonly failure: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}
