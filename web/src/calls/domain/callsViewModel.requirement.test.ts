import { describe, expect, it } from 'vitest';
import { handoffReasonLabelOf, handoffReasonTextOf } from './callsViewModel';

describe('phone handoff reasons', () => {
  it.each([
    ['outside_reception_hours', '営業時間外'],
    ['ungrounded_answer', '回答情報に根拠なし'],
    ['monthly_ai_usage_limit', '月間の利用上限'],
  ] as const)('shows %s in Japanese on inquiry detail', (reason, label) => {
    expect(handoffReasonLabelOf({ handoffReason: reason })).toBe(label);
    expect(handoffReasonTextOf(reason)).toBe(label);
    expect(handoffReasonTextOf(reason)).not.toBe(reason);
  });
});
