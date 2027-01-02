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
  listDue(nowIso: string): Promise<NotificationDeliveryDueRecord[]>;
  claim(input: { id: string; nowIso: string; leaseUntil: string }): Promise<boolean>;
  markDelivered(input: { id: string; attemptCount: number; updatedAt: string }): Promise<void>;
  markAttemptFailed(input: {
    id: string;
    attemptCount: number;
    nextAttemptAt: string | null;
    failure: string;
    updatedAt: string;
  }): Promise<void>;
  markStopped(input: { id: string; updatedAt: string }): Promise<void>;
  list(input: {
    tenantId: string;
    limit: number;
    offset: number;
  }): Promise<{ deliveries: NotificationDeliveryListRecord[]; total: number }>;
}

export interface NotificationDeliveryDueRecord {
  readonly id: string;
  readonly inquiryCallId: string;
  readonly attemptCount: number;
  readonly destinationKind: 'email' | 'slack' | 'teams' | 'google_chat';
  readonly emailAddress: string | null;
  readonly webhookUrlEncrypted: string | null;
  readonly destinationState: 'active' | 'stopped';
  readonly purpose: string | null;
  readonly companyName: string | null;
  readonly personName: string | null;
  readonly callbackPhoneNumber: string | null;
  readonly callerPhoneNumber: string | null;
  readonly startedAt: string;
}
