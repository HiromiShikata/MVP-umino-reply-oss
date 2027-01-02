import { describe, expect, it } from 'vitest';
import type { PhoneLine } from '../../entity/phone-line/PhoneLine';
import type { Tenant } from '../../entity/tenant/Tenant';
import type { PhoneLineRepository } from '../adapter-interface/repository/PhoneLineRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { Result } from '../Result';
import { phoneLineRead } from './PhoneLineRead';

const NOW = '2026-12-28T00:00:00.000Z';
const TENANT_ID = 'tenant-new';

const tenant: Tenant = { id: TENANT_ID, name: 'Acme Clinic', status: 'active', createdAt: NOW };

const tenantRepositoryWith = (tenants: readonly Tenant[]): TenantRepository => ({
  findById: async (tenantId) => tenants.find((candidate) => candidate.id === tenantId) ?? null,
  list: async () => [...tenants],
  updateStatus: async () => undefined,
  insert: async () => undefined,
  usageCounts: async () => ({ users: 0, organizations: 0, inquiries: 0, calls: 0, answerDocuments: 0 }),
  listUsageCounts: async () => new Map(),
});

const emptyPhoneLineRepository = (): PhoneLineRepository => ({
  findByTenant: async () => null,
  listByTenant: async () => [],
  updateBusinessHoursByTenant: async () => undefined,
  save: async () => undefined,
});

describe('phoneLineRead', () => {
  it('returns the default line for a tenant with no stored row, and not_found for an unknown tenant', async () => {
    const cases: ReadonlyArray<{
      readonly name: string;
      readonly tenantId: string;
      readonly expected: Result<PhoneLine>;
    }> = [
      {
        name: 'tenant with no phone_lines row',
        tenantId: TENANT_ID,
        expected: {
          ok: true,
          value: {
            id: '',
            tenantId: TENANT_ID,
            organizationId: null,
            phoneNumber: null,
            businessHoursJson: '{"start":"09:00","end":"22:00"}',
            outOfHoursGuidance: '',
            handoffDestination: null,
            greetingText: '',
            receptionMode: 'answer_registered',
            recordingMode: 'ask_consent',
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
      const read = phoneLineRead({
        phoneLineRepository: emptyPhoneLineRepository(),
        tenantRepository: tenantRepositoryWith([tenant]),
      });

      const result = await read(testCase.tenantId);

      expect(result, testCase.name).toMatchObject(testCase.expected);
    }
  });
});
