import type { Inquiry, InquiryStatus } from '../../../entity/inquiry/Inquiry';
import type { InquiryHandoff } from '../../../entity/inquiry-handoff/InquiryHandoff';
import type { InquiryMessage } from '../../../entity/inquiry-message/InquiryMessage';

export interface InquiryWithVisitorAccess {
  readonly inquiry: Inquiry;
  readonly visitorTokenHash: string | null;
}

export interface InquiryMessageWithCitations {
  readonly message: InquiryMessage;
  readonly citedKnowledgeTitles: readonly string[];
}

export interface VisitorInquiryRepository {
  findWithVisitorAccess(inquiryId: string): Promise<InquiryWithVisitorAccess | null>;
  insert(inquiry: Inquiry, visitorTokenHash: string): Promise<void>;
  updateStatus(inquiryId: string, status: InquiryStatus): Promise<void>;
  insertMessage(message: InquiryMessage): Promise<void>;
  listRecentMessages(inquiryId: string, limit: number): Promise<readonly InquiryMessageWithCitations[]>;
  listMessages(inquiryId: string): Promise<readonly InquiryMessageWithCitations[]>;
  linkCitations(inquiryMessageId: string, knowledgeDocumentIds: readonly string[]): Promise<void>;
  findHandoff(inquiryId: string): Promise<InquiryHandoff | null>;
  insertHandoff(handoff: InquiryHandoff): Promise<void>;
  updateHandoffContact(
    inquiryId: string,
    contact: {
      readonly contactName: string | null;
      readonly contactEmail: string | null;
      readonly contactPhone: string | null;
    },
  ): Promise<void>;
}
