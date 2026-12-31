import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { InquiryStatusPill, type InquiryStatusPillStatus } from './InquiryStatusPill';

describe('InquiryStatusPill', () => {
  it.each([
    ['todo', '要対応', 'todo'],
    ['handoff', '引き継ぎ中', 'hand'],
    ['done', '対応済み', 'done'],
    ['answered', '回答済み', 'ai'],
  ] as const satisfies readonly (readonly [InquiryStatusPillStatus, string, string])[])(
    'shows the design label %s and its colour class family %s',
    (status, label, designClass) => {
      const { container } = render(<InquiryStatusPill status={status} />);
      expect(screen.getByText(label)).toBeTruthy();
      const pill = container.querySelector(`.${designClass}`);
      expect(pill).not.toBeNull();
      expect(pill?.textContent).toContain(label);
    },
  );

  it.each([
    ['todo', '要対応'],
    ['handoff', '引き継ぎ中'],
    ['done', '対応済み'],
    ['answered', '回答済み'],
  ] as const satisfies readonly (readonly [InquiryStatusPillStatus, string])[])(
    'renders an icon next to the label of %s',
    (status, label) => {
      const { container } = render(<InquiryStatusPill status={status} />);
      expect(screen.getByText(label)).toBeTruthy();
      expect(container.querySelector('svg')).not.toBeNull();
    },
  );
});
