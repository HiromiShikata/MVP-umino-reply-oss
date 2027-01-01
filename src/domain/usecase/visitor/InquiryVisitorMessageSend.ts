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
import { resolveVisitorInquiry, type VisitorAccessDependencies } from './VisitorAccess';
import { visitorRequestAccept } from './VisitorRequestAccept';

export const CONVERSATION_TURNS_FOR_ANSWER = 10;

export const inquiryVisitorMessageSend =
  (
    deps: VisitorAccessDependencies &
      InquiryAnswerDependencies & {
        readonly botProfileRepository: BotProfileRepository;
        readonly visitorRequestRepository: VisitorRequestRepository;
        readonly limitPerMinute: number;
      },
  ) =>
  async (input: {
    readonly inquiryId: string;
    readonly visitorToken: string | null;
    readonly parentOrigin: string | null;
    readonly sourceKey: string;
    readonly question: string;
  }): Promise<Result<AsyncGenerator<InquiryAnswerEvent, void, void>>> => {
    const access = await resolveVisitorInquiry(deps, input.inquiryId, input.visitorToken, input.parentOrigin);
    if (!access.ok) {
      return failure(access.error);
    }
    const accepted = await visitorRequestAccept({
      visitorRequestRepository: deps.visitorRequestRepository,
      runtime: deps.runtime,
      limitPerMinute: deps.limitPerMinute,
    })(input.sourceKey);
    if (!accepted.ok) {
      return failure(accepted.error);
    }
    if (access.value.inquiry.status === 'closed') {
      return failure({ code: 'conflict', message: 'このお問い合わせは終了しています。' });
    }
    const question = validateVisitorQuestion(input.question);
    if (!question.ok) {
      return failure({ code: 'invalid_input', message: question.message });
    }

    const earlier = await deps.inquiryRepository.listRecentMessages(input.inquiryId, CONVERSATION_TURNS_FOR_ANSWER);
    const visitorMessage: InquiryMessage = {
      id: deps.runtime.newId(),
      inquiryId: input.inquiryId,
      sender: 'visitor',
      body: question.value,
      createdAt: deps.runtime.nowIso(),
    };
    await deps.inquiryRepository.insertMessage(visitorMessage);

    const events = inquiryAnswerGenerate(deps)({
      tenantId: access.value.inquiry.tenantId,
      companyName:
        (await deps.botProfileRepository.findByTenantId(access.value.inquiry.tenantId))?.companyName ??
        access.value.tenant.name,
      inquiryId: input.inquiryId,
      question: question.value,
      conversation: earlier.map(({ message }) => ({ sender: message.sender, body: message.body })),
    });
    return success(events);
  };
