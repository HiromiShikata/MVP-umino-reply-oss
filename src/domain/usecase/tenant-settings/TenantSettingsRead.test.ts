import { describe, expect, it } from 'vitest';
import type { TenantSettings } from '../../entity/tenant-settings/TenantSettings';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { TenantSettingsRepository } from '../adapter-interface/repository/TenantSettingsRepository';
import { tenantSettingsRead } from './TenantSettingsRead';

const TENANT_ID = 'tenant-sample-kobo';

const settings: TenantSettings = {
  tenantId: TENANT_ID,
  companyName: '株式会社星砂ラボ',
  contactEmail: null,
  recordingRetentionDays: 90,
  transcriptRetentionDays: 365,
  aiMonthlyLimitYen: 10000,
};

const usageRecords = [
  { occurredAt: '2026-12-31T14:59:59.000Z', costMicroYen: 2_000_000 },
  { occurredAt: '2026-12-31T16:00:00.000Z', costMicroYen: 3_000_000 },
] as const;

describe('tenantSettingsRead', () => {
  it.each([
    {
      name: 'the first moment of January 2027 in Japan',
      nowIso: '2026-12-31T16:00:00.000Z',
      expectedUsageYen: 3,
    },
    {
      name: 'the last second of December 2026 in Japan',
      nowIso: '2026-12-31T14:59:59.000Z',
      expectedUsageYen: 2,
    },
  ])('counts the company settings AI usage in the JST month for $name', async ({ nowIso, expectedUsageYen }) => {
    const repository: TenantSettingsRepository = {
      findByTenant: async () => settings,
      save: async () => undefined,
      sumAiCostMicroYen: async (_tenantId, fromIso, toIso) =>
        usageRecords
          .filter(({ occurredAt }) => occurredAt >= fromIso && occurredAt < toIso)
          .reduce((total, { costMicroYen }) => total + costMicroYen, 0),
    };
    const runtime: RuntimePort = {
      nowIso: () => nowIso,
      newId: () => 'unused-id',
      newSecret: () => 'unused-secret',
      hashSecret: async (secret) => secret,
    };

    const result = await tenantSettingsRead({ tenantSettingsRepository: repository, runtime })(TENANT_ID);

    expect(result).toEqual({
      ok: true,
      value: { settings, aiMonthlyUsageYen: expectedUsageYen },
    });
  });
});
