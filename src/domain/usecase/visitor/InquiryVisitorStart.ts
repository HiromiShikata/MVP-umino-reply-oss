import type { Inquiry } from '../../entity/inquiry/Inquiry';
import type { InquiryMessage } from '../../entity/inquiry-message/InquiryMessage';
import { validateVisitorQuestion } from '../../policy/VisitorContact';
import type { BotProfileRepository } from '../adapter-interface/repository/BotProfileRepository';
import type { VisitorRequestRepository } from '../adapter-interface/repository/VisitorRequestRepository';
import {
  type InquiryAnswerDependencies,
  type InquiryAnswerEvent,
  inquiryAnswerGenerate,
} from '../answer/InquiryAnswerGenerate';
import { failure, type Result, success } from '../Result';
import { resolveServedWidget, type VisitorAccessDependencies } from './VisitorAccess';
import { visitorRequestAccept } from './VisitorRequestAccept';

export interface InquiryVisitorStartResult {
  readonly inquiryId: string;
  readonly visitorToken: string;
  readonly events: AsyncGenerator<InquiryAnswerEvent, void, void>;
}

export const inquiryVisitorStart =
  (
    deps: VisitorAccessDependencies &
      InquiryAnswerDependencies & {
        readonly botProfileRepository: BotProfileRepository;
        readonly visitorRequestRepository: VisitorRequestRepository;
        readonly limitPerMinute: number;
      },
  ) =>
  async (input: {
    readonly siteCode: string;
    readonly parentOrigin: string | null;
    readonly sourceKey: string;
    readonly question: string;
  }): Promise<Result<InquiryVisitorStartResult>> => {
    const served = await resolveServedWidget(deps, input.siteCode, input.parentOrigin);
    if (!served.ok) {
      return failure(served.error);
    }
    const accepted = await visitorRequestAccept({
      visitorRequestRepository: deps.visitorRequestRepository,
      runtime: deps.runtime,
      limitPerMinute: deps.limitPerMinute,
    })(input.sourceKey);
    if (!accepted.ok) {
      return failure(accepted.error);
    }
    if (served.value.widget.acceptingState === 'paused') {
      return failure({ code: 'conflict', message: '受付を停止しています。' });
    }
    const question = validateVisitorQuestion(input.question);
    if (!question.ok) {
      return failure({ code: 'invalid_input', message: question.message });
    }

    const now = deps.runtime.nowIso();
    const inquiryId = deps.runtime.newId();
    const visitorToken = deps.runtime.newSecret();
    const inquiry: Inquiry = {
      id: inquiryId,
      tenantId: served.value.tenant.id,
      organizationId: served.value.widget.organizationId,
      channel: 'web',
      webWidgetId: served.value.widget.id,
      phoneLineId: null,
      status: 'open',
      createdAt: now,
    };
    await deps.inquiryRepository.insert(inquiry, await deps.runtime.hashSecret(visitorToken));
    const visitorMessage: InquiryMessage = {
      id: deps.runtime.newId(),
      inquiryId,
      sender: 'visitor',
      body: question.value,
      createdAt: now,
    };
    await deps.inquiryRepository.insertMessage(visitorMessage);

    const events = inquiryAnswerGenerate(deps)({
      tenantId: inquiry.tenantId,
      companyName:
        (await deps.botProfileRepository.findByTenantId(inquiry.tenantId))?.companyName ?? served.value.tenant.name,
      inquiryId,
      question: question.value,
      conversation: [],
    });
    return success({ inquiryId, visitorToken, events });
  };
