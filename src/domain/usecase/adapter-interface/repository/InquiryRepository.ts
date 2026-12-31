import type { InquiryChannel, InquiryStatus } from '../../../entity/inquiry/Inquiry';
import type { InquiryHandlingUser } from '../../../policy/InquiryVisibility';

export interface InquiryListRecord {
  readonly id: string;
  readonly channel: InquiryChannel;
  readonly createdAt: string;
  readonly organizationId: string | null;
  readonly organizationName: string | null;
  readonly assigneeUserId: string | null;
  readonly assigneeName: string | null;
  readonly inquiryStatus: InquiryStatus;
  readonly handoffStatus: string | null;
  readonly handoffReason: string | null;
  readonly question: string;
}
export interface InquiryMessageRecord {
  readonly id: string;
  readonly sender: 'visitor' | 'ai' | 'staff';
  readonly body: string;
  readonly createdAt: string;
  readonly documentId: string | null;
  readonly documentTitle: string | null;
  readonly documentStatus: 'draft' | 'published' | null;
}
export interface InquiryHandoffRecord {
  readonly reason: string;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly status: 'waiting' | 'accepted' | 'done';
}
export interface InquiryCallRecord {
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly recordingConsent: boolean;
  readonly transcriptConsent: boolean;
  readonly recordingStorageKey: string | null;
}
export interface InquiryRepository {
  listHandlingUsers(tenantId: string, orderBy?: 'displayName' | 'email'): Promise<InquiryHandlingUser[]>;
  list(input: {
    tenantId: string;
    organizationIds: readonly string[] | null;
    channel: string | null;
    assignee: string | null;
    query: string | null;
  }): Promise<InquiryListRecord[]>;
  find(input: {
    tenantId: string;
    inquiryId: string;
    organizationIds: readonly string[] | null;
  }): Promise<InquiryListRecord | null>;
  listMessages(inquiryId: string): Promise<InquiryMessageRecord[]>;
  findHandoff(inquiryId: string): Promise<InquiryHandoffRecord | null>;
  findCall(inquiryId: string): Promise<InquiryCallRecord | null>;
  listRecordingStorageKeys(inquiryId: string): Promise<string[]>;
  insertMessage(input: { id: string; inquiryId: string; body: string; createdAt: string }): Promise<void>;
  updateHandoff(inquiryId: string, status: string): Promise<void>;
  hasHandoff(inquiryId: string): Promise<boolean>;
  updateAssignee(inquiryId: string, assigneeUserId: string | null): Promise<void>;
  reportError(input: {
    id: string;
    messageId: string;
    inquiryId: string;
    reason: string;
    userId: string;
    occurredAt: string;
  }): Promise<void>;
  delete(inquiryId: string): Promise<void>;
}
