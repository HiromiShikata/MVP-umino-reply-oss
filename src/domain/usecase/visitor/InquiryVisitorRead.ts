import type { InquiryStatus } from '../../entity/inquiry/Inquiry';
import type { InquiryMessageSender } from '../../entity/inquiry-message/InquiryMessage';
import type { VisitorInquiryRepository } from '../adapter-interface/repository/VisitorInquiryRepository';
import { failure, type Result, success } from '../Result';
import { resolveVisitorInquiry, type VisitorAccessDependencies } from './VisitorAccess';

export interface VisitorMessageView {
  readonly id: string;
  readonly sender: InquiryMessageSender;
  readonly body: string;
  readonly createdAt: string;
  readonly citedKnowledgeTitles: readonly string[];
}

export interface VisitorInquiryView {
  readonly inquiryId: string;
  readonly status: InquiryStatus;
  readonly messages: readonly VisitorMessageView[];
}

export const inquiryVisitorRead =
  (deps: VisitorAccessDependencies & { readonly inquiryRepository: VisitorInquiryRepository }) =>
  async (input: {
    readonly inquiryId: string;
    readonly visitorToken: string | null;
    readonly parentOrigin: string | null;
  }): Promise<Result<VisitorInquiryView>> => {
    const access = await resolveVisitorInquiry(deps, input.inquiryId, input.visitorToken, input.parentOrigin);
    if (!access.ok) {
      return failure(access.error);
    }
    const messages = await deps.inquiryRepository.listMessages(input.inquiryId);
    return success({
      inquiryId: input.inquiryId,
      status: access.value.inquiry.status,
      messages: messages.map(({ message, citedKnowledgeTitles }) => ({
        id: message.id,
        sender: message.sender,
        body: message.body,
        createdAt: message.createdAt,
        citedKnowledgeTitles,
      })),
    });
  };
