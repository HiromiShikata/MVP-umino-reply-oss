import { DEFAULT_VISITOR_REQUESTS_PER_MINUTE } from '../../../domain/policy/VisitorRequestRate';
import { unconfiguredAnswerEngine } from '../../answer/UnconfiguredAnswerEngine';
import { d1OutboxMailPort } from '../../mail/D1OutboxMailPort';
import { mailInquiryHandoffNotifier } from '../../mail/MailInquiryHandoffNotifier';
import { d1InquiryNoticeRecipientRepository } from '../../repository/d1/D1InquiryNoticeRecipientRepository';
import { accountHandlers } from './accountHandlers';
import { auditLogHandlers } from './auditLogHandlers';
import { callHandlers } from './callHandlers';
import { directoryImportHandlers } from './directoryImportHandlers';
import { googleSessionHandlers } from './googleSessionHandlers';
import type { Handler, HandlerDependencies, HandlerMap } from './handlerSupport';
import { inquiryHandlers } from './inquiryHandlers';
import { invitationHandlers } from './invitationHandlers';
import { knowledgeDocumentHandlers } from './knowledgeDocumentHandlers';
import { organizationHandlers } from './organizationHandlers';
import { phoneNumberAssignmentHandlers } from './phoneNumberAssignmentHandlers';
import { phoneNumberPoolHandlers } from './phoneNumberPoolHandlers';
import { roleHandlers } from './roleHandlers';
import { serviceReleaseHandlers } from './serviceReleaseHandlers';
import { sessionHandlers } from './sessionHandlers';
import { settingsHandlers } from './settingsHandlers';
import { tenantHandlers } from './tenantHandlers';
import { userHandlers } from './userHandlers';
import { visitorHandlers } from './visitorHandlers';

const HANDLER_FACTORIES: readonly ((dependencies: HandlerDependencies) => HandlerMap)[] = [
  accountHandlers,
  callHandlers,
  auditLogHandlers,
  directoryImportHandlers,
  googleSessionHandlers,
  invitationHandlers,
  knowledgeDocumentHandlers,
  inquiryHandlers,
  organizationHandlers,
  phoneNumberPoolHandlers,
  phoneNumberAssignmentHandlers,
  roleHandlers,
  sessionHandlers,
  serviceReleaseHandlers,
  settingsHandlers,
  tenantHandlers,
  userHandlers,
  (dependencies) =>
    visitorHandlers({
      sql: dependencies.sql,
      runtime: dependencies.runtime,
      answerEngine: dependencies.answerEngine ?? unconfiguredAnswerEngine,
      visitorRequestsPerMinute: dependencies.visitorRequestsPerMinute ?? DEFAULT_VISITOR_REQUESTS_PER_MINUTE,
      inquiryHandoffNotifier:
        dependencies.inquiryHandoffNotifier ??
        mailInquiryHandoffNotifier({
          sql: dependencies.sql,
          recipientRepository: d1InquiryNoticeRecipientRepository({ sql: dependencies.sql }),
          mailPort: d1OutboxMailPort({ sql: dependencies.sql, runtime: dependencies.runtime }),
          publicBaseUrl: dependencies.publicBaseUrl,
        }),
    }),
];

export const mergeHandlerMaps = (maps: readonly HandlerMap[]): HandlerMap => {
  const merged: Record<string, Handler> = {};
  for (const map of maps) {
    for (const [endpointId, handler] of Object.entries(map)) {
      if (Object.hasOwn(merged, endpointId)) {
        throw new Error(`Endpoint "${endpointId}" has more than one handler`);
      }
      merged[endpointId] = handler;
    }
  }
  return merged;
};

export const createHandlerRegistry = (dependencies: HandlerDependencies): HandlerMap =>
  mergeHandlerMaps(HANDLER_FACTORIES.map((factory) => factory(dependencies)));
