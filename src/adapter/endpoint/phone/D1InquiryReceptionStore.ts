import type { ReceptionIntakeAnswers } from '../../../domain/policy/ReceptionIntake';
import type { SqlClient } from '../../repository/SqlClient';
import { createD1InquiryCallStore } from './D1InquiryCallStore';
import type { InquiryReceptionStore } from './InquiryReceptionSession';

export const createD1InquiryReceptionStore = (
  deps: Parameters<typeof createD1InquiryCallStore>[0] & { readonly sql: SqlClient; readonly clock: () => string },
): InquiryReceptionStore => {
  const base = createD1InquiryCallStore(deps);
  return {
    recordConsent: base.recordConsent,
    appendTranscriptSegment: base.appendTranscriptSegment,
    appendRecordingAudio: base.appendRecordingAudio,
    recordReceivedAudio: base.recordReceivedAudio,
    recordAiCost: base.recordAiCost,
    endCall: base.endCall,
    isAiSpendLimitReached: base.isAiSpendLimitReached,
    recordHandoff: base.recordHandoff,
    recordContactPhone: base.recordContactPhone,
    withdrawCallContent: base.withdrawCallContent,
    async saveReception(answers: ReceptionIntakeAnswers) {
      await deps.sql.run(
        `INSERT INTO inquiry_call_receptions (inquiry_call_id, tenant_id, purpose, company_name, person_name, callback_phone_number, captured_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (inquiry_call_id) DO UPDATE SET
           purpose = excluded.purpose,
           company_name = excluded.company_name,
           person_name = excluded.person_name,
           callback_phone_number = excluded.callback_phone_number,
           captured_at = excluded.captured_at`,
        [
          deps.inquiryId,
          deps.tenantId,
          answers.purpose,
          answers.companyName,
          answers.personName,
          answers.callbackPhoneNumber,
          deps.clock(),
        ],
      );
    },
  };
};
