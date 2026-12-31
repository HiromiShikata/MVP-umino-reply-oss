import { deriveInquiryStaffStatus } from '../../entity/inquiry/InquiryStaffStatus';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import { type InquiryDependencies, inquiryOrganizationIds } from './inquirySupport';

export const inquiryRead =
  (deps: InquiryDependencies) => async (input: { actor: AuthenticatedActor; tenantId: string; inquiryId: string }) => {
    const inquiry = await deps.inquiryRepository.find({
      tenantId: input.tenantId,
      inquiryId: input.inquiryId,
      organizationIds: await inquiryOrganizationIds(deps, input.actor),
    });
    if (inquiry === null) return null;
    const rows = await deps.inquiryRepository.listMessages(input.inquiryId);
    const messages = new Map<
      string,
      {
        id: string;
        sender: 'visitor' | 'ai' | 'staff';
        body: string;
        createdAt: string;
        citedKnowledgeDocuments: { id: string; title: string; status: 'draft' | 'published' }[];
      }
    >();
    for (const row of rows) {
      const message = messages.get(row.id) ?? {
        id: row.id,
        sender: row.sender,
        body: row.body,
        createdAt: row.createdAt,
        citedKnowledgeDocuments: [],
      };
      if (row.documentId !== null)
        message.citedKnowledgeDocuments.push({
          id: row.documentId,
          title: row.documentTitle as string,
          status: row.documentStatus as 'draft' | 'published',
        });
      messages.set(row.id, message);
    }
    return {
      inquiry: {
        ...inquiry,
        question: inquiry.channel === 'phone' && inquiry.question === '' ? '電話のお問い合わせ' : inquiry.question,
        status: deriveInquiryStaffStatus({
          inquiryStatus: inquiry.inquiryStatus,
          handoffStatus: inquiry.handoffStatus,
        }),
      },
      messages: [...messages.values()],
      handoff: await deps.inquiryRepository.findHandoff(input.inquiryId),
      call: await deps.inquiryRepository.findCall(input.inquiryId),
    };
  };
