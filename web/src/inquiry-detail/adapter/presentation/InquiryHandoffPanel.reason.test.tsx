import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { InquirySummary } from '../../../../../src/contract/v1/dto';
import { InquiryHandoffPanel } from './InquiryHandoffPanel';

const inquiry = { assignee: null } as InquirySummary;

describe('InquiryHandoffPanel handoff reason of a phone inquiry', () => {
  it.each([
    ['outside_reception_hours', '営業時間外'],
    ['ungrounded_answer', '回答情報に根拠なし'],
    ['monthly_ai_usage_limit', '月間の利用上限'],
    ['回答情報で答えられない', '回答情報で答えられない'],
  ])('shows %s in Japanese', (reason, shown) => {
    render(
      <InquiryHandoffPanel
        inquiry={inquiry}
        handoff={{ reason, status: 'waiting', contactEmail: null, contactPhone: null }}
        candidates={[]}
        currentUserId="user"
        onAssigneeChange={() => {}}
        onHandoffStatusChange={() => {}}
      />,
    );

    expect(screen.getByText(shown)).toBeTruthy();
  });
});
