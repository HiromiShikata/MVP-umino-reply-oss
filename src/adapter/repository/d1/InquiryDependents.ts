export const deleteDependentsStatements = (inquiryIds: string): readonly string[] => [
  `DELETE FROM inquiry_error_reports WHERE inquiry_id IN ${inquiryIds}`,
  `DELETE FROM inquiry_call_consents WHERE inquiry_call_id IN
     (SELECT c.id FROM inquiry_calls c WHERE c.inquiry_id IN ${inquiryIds})`,
  `INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen)
     SELECT id, tenant_id, NULL, occurred_at, cost_micro_yen FROM answer_usage_records WHERE inquiry_id IN ${inquiryIds}`,
  `DELETE FROM answer_usage_records WHERE inquiry_id IN ${inquiryIds}`,
];
