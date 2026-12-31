import { describe, expect, it } from 'vitest';
import { tenantStatusAction } from './TenantUsageLabel';

describe('TenantUsageLabel', () => {
  it('returns the action label and next status for each tenant status', () => {
    const cases = [
      {
        name: 'offers stopping an active tenant',
        input: 'active' as const,
        expected: { label: 'テナントを停止', nextStatus: 'suspended' as const },
      },
      {
        name: 'offers resuming a suspended tenant',
        input: 'suspended' as const,
        expected: { label: 'テナントを再開', nextStatus: 'active' as const },
      },
    ];

    for (const testCase of cases) {
      expect(tenantStatusAction(testCase.input), testCase.name).toEqual(testCase.expected);
    }
  });
});
