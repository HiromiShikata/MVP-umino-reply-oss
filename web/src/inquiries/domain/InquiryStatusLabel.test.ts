import { describe, expect, it } from 'vitest';
import { inquiryStatusLabel } from './InquiryStatusLabel';

describe('inquiryStatusLabel', () => {
  it.each([
    ['todo', '要対応'],
    ['handoff', '引き継ぎ中'],
    ['done', '対応済み'],
    ['answered', '回答済み'],
  ] as const)('labels %s', (status, expected) => expect(inquiryStatusLabel(status)).toBe(expected));
});
