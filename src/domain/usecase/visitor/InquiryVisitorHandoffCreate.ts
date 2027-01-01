import type { InquiryHandoff } from '../../entity/inquiry-handoff/InquiryHandoff';
import { type VisitorContactInput, validateVisitorContact } from '../../policy/VisitorContact';
import type { InquiryHandoffNotifier } from '../adapter-interface/InquiryHandoffNotifier';
import type { VisitorInquiryRepository } from '../adapter-interface/repository/VisitorInquiryRepository';
import { failure, type Result, success } from '../Result';
import { inquiryHandoffStoredNotify } from './InquiryHandoffStoredNotify';
import { resolveVisitorInquiry, type VisitorAccessDependencies } from './VisitorAccess';

export const inquiryVisitorHandoffCreate =
  (
    deps: VisitorAccessDependencies & {
      readonly inquiryRepository: VisitorInquiryRepository;
      readonly inquiryHandoffNotifier: InquiryHandoffNotifier;
    },
  ) =>
  async (input: {
    readonly inquiryId: string;
    readonly visitorToken: string | null;
    readonly parentOrigin: string | null;
    readonly contact: VisitorContactInput;
  }): Promise<Result<null>> => {
    const access = await resolveVisitorInquiry(deps, input.inquiryId, input.visitorToken, input.parentOrigin);
    if (!access.ok) {
      return failure(access.error);
    }
    const contact = validateVisitorContact(input.contact);
    if (!contact.ok) {
      return failure({ code: 'invalid_input', message: contact.message });
    }
    const existing = await deps.inquiryRepository.findHandoff(input.inquiryId);
    const handoff: InquiryHandoff | null = existing ?? {
      id: deps.runtime.newId(),
      inquiryId: input.inquiryId,
      reason: '訪問者が連絡先を送信',
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      status: 'waiting',
    };
    if (existing === null) {
      await deps.inquiryRepository.insertHandoff(handoff);
    }
    await deps.inquiryRepository.updateHandoffContact(input.inquiryId, {
      contactName: contact.value.name,
      contactEmail: contact.value.email,
      contactPhone: contact.value.phone,
    });
    await deps.inquiryRepository.updateStatus(input.inquiryId, 'handoff');
    if (existing === null) {
      await inquiryHandoffStoredNotify(deps.inquiryHandoffNotifier ?? null, {
        tenantId: access.value.inquiry.tenantId,
        inquiryId: input.inquiryId,
      });
    }
    return success(null);
  };
