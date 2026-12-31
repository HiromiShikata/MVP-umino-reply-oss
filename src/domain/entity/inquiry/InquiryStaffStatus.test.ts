import { describe, expect, it } from 'vitest';
import { deriveInquiryStaffStatus, type InquiryStaffStatus } from './InquiryStaffStatus';

describe('deriveInquiryStaffStatus', () => {
  it.each([
    ['open', null, 'todo'],
    ['answered', null, 'answered'],
    ['closed', null, 'done'],
    ['handoff', null, 'todo'],
    ['open', 'waiting', 'todo'],
    ['answered', 'waiting', 'todo'],
    ['handoff', 'accepted', 'handoff'],
    ['closed', 'accepted', 'handoff'],
    ['handoff', 'done', 'done'],
    ['answered', 'done', 'done'],
  ])('derives %s with handoff %s as %s', (inquiryStatus, handoffStatus, expected) =>
    expect(deriveInquiryStaffStatus({ inquiryStatus: inquiryStatus as InquiryStaffStatus, handoffStatus })).toBe(
      expected,
    ),
  );
});
