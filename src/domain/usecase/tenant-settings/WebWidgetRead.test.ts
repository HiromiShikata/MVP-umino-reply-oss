import { describe, expect, it } from 'vitest';
import type { Tenant } from '../../entity/tenant/Tenant';
import type { WebWidget } from '../../entity/web-widget/WebWidget';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { WebWidgetRepository } from '../adapter-interface/repository/WebWidgetRepository';
import type { Result } from '../Result';
import { webWidgetRead } from './WebWidgetRead';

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

const emptyWebWidgetRepository = (): WebWidgetRepository => ({
  findBySiteCode: async () => null,
  findById: async () => null,
  findByTenant: async () => null,
  save: async () => undefined,
});

describe('webWidgetRead', () => {
  it('returns the paused default for a tenant with no stored row, and not_found for an unknown tenant', async () => {
    const cases: ReadonlyArray<{
      readonly name: string;
      readonly tenantId: string;
      readonly expected: Result<WebWidget>;
    }> = [
      {
        name: 'tenant with no web_widgets row',
        tenantId: TENANT_ID,
        expected: {
          ok: true,
          value: {
            id: '',
            tenantId: TENANT_ID,
            organizationId: null,
            siteCode: '',
            allowedOrigins: [],
            acceptingState: 'paused',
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
      const read = webWidgetRead({
        webWidgetRepository: emptyWebWidgetRepository(),
        tenantRepository: tenantRepositoryWith([tenant]),
      });

      const result = await read(testCase.tenantId);

      expect(result, testCase.name).toMatchObject(testCase.expected);
    }
  });
});
