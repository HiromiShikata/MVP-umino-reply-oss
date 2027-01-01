import { describe, expect, it } from 'vitest';
import type { BotProfile } from '../../entity/bot-profile/BotProfile';
import type { Tenant } from '../../entity/tenant/Tenant';
import type { BotProfileRepository } from '../adapter-interface/repository/BotProfileRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { Result } from '../Result';
import { botProfileRead } from './BotProfileRead';

const NOW = '2026-12-28T00:00:00.000Z';
const TENANT_ID = 'tenant-new';
const TENANT_NAME = 'Acme Clinic';

const tenant: Tenant = { id: TENANT_ID, name: TENANT_NAME, status: 'active', createdAt: NOW };

const tenantRepositoryWith = (tenants: readonly Tenant[]): TenantRepository => ({
  findById: async (tenantId) => tenants.find((candidate) => candidate.id === tenantId) ?? null,
  list: async () => [...tenants],
  updateStatus: async () => undefined,
  insert: async () => undefined,
  usageCounts: async () => ({ users: 0, organizations: 0, inquiries: 0, calls: 0, answerDocuments: 0 }),
  listUsageCounts: async () => new Map(),
});

const emptyBotProfileRepository = (): BotProfileRepository => ({
  findByTenantId: async () => null,
  findByTenant: async () => null,
  save: async () => undefined,
});

describe('botProfileRead', () => {
  it('returns the default profile for a tenant with no stored row, and not_found for an unknown tenant', async () => {
    const cases: ReadonlyArray<{
      readonly name: string;
      readonly tenantId: string;
      readonly expected: Result<BotProfile>;
    }> = [
      {
        name: 'tenant with no bot_profiles row',
        tenantId: TENANT_ID,
        expected: {
          ok: true,
          value: {
            tenantId: TENANT_ID,
            botName: TENANT_NAME,
            companyName: TENANT_NAME,
            accentColor: '#2F5E9E',
            iconDataUrl: null,
            firstGreeting: '',
          },
        },
      },
      {
        name: 'tenant id that does not exist',
        tenantId: 'tenant-missing',
        expected: { ok: false, error: { code: 'not_found' } },
      },
    ];

    for (const testCase of cases) {
      const read = botProfileRead({
        botProfileRepository: emptyBotProfileRepository(),
        tenantRepository: tenantRepositoryWith([tenant]),
      });

      const result = await read(testCase.tenantId);

      expect(result, testCase.name).toEqual(testCase.expected);
    }
  });
});
