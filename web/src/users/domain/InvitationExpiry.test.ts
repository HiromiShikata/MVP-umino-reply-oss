import { describe, expect, it } from 'vitest';
import { isInvitationUsable } from './InvitationExpiry';

describe('isInvitationUsable', () => {
  it.each([
    ['before expiry', '2027-01-01T23:59:59.999Z', true],
    ['at expiry', '2027-01-02T00:00:00.000Z', false],
    ['after expiry', '2027-01-02T00:00:00.001Z', false],
  ])('returns %s', (_name, nowIso, expected) => {
    expect(isInvitationUsable('2027-01-02T00:00:00.000Z', nowIso)).toBe(expected);
  });
});
