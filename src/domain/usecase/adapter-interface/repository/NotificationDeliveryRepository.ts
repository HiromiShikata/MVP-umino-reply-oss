export interface NotificationDeliveryListRecord {
  readonly id: string;
  readonly inquiryCallId: string;
  readonly destinationId: string;
  readonly destinationName: string;
  readonly destinationKind: 'email' | 'slack' | 'teams' | 'google_chat';
  readonly state: 'pending' | 'delivered' | 'failed';
  readonly attemptCount: number;
  readonly failure: string | null;
  readonly callStartedAt: string;
  readonly updatedAt: string;
}

export interface NotificationDeliveryRepository {
  list(input: {
    tenantId: string;
    limit: number;
    offset: number;
  }): Promise<{ deliveries: NotificationDeliveryListRecord[]; total: number }>;
}
