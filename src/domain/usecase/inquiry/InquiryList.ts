import { deriveInquiryStaffStatus } from '../../entity/inquiry/InquiryStaffStatus';
import type { AuthenticatedActor } from '../../policy/AuthenticatedActor';
import { type InquiryDependencies, inquiryOrganizationIds } from './inquirySupport';

export const inquiryList =
  (deps: InquiryDependencies) =>
  async (input: {
    actor: AuthenticatedActor;
    tenantId: string;
    channel: string | null;
    assignee: string | null;
    query: string | null;
    status: string | null;
  }) => {
    const rows = await deps.inquiryRepository.list({
      tenantId: input.tenantId,
      organizationIds: await inquiryOrganizationIds(deps, input.actor),
      channel: input.channel,
      assignee: input.assignee,
      query: input.query,
    });
    const inquiries = rows
      .map((row) => ({
        ...row,
        question: row.channel === 'phone' && row.question === '' ? '電話のお問い合わせ' : row.question,
        status: deriveInquiryStaffStatus({ inquiryStatus: row.inquiryStatus, handoffStatus: row.handoffStatus }),
      }))
      .filter((row) => input.status === null || row.status === input.status);
    const statusCounts = { todo: 0, handoff: 0, done: 0, answered: 0 } as Record<string, number>;
    for (const row of rows) {
      const status = deriveInquiryStaffStatus({ inquiryStatus: row.inquiryStatus, handoffStatus: row.handoffStatus });
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    }
    return { inquiries, statusCounts };
  };
