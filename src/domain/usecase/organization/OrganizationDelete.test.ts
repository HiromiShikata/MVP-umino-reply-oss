import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../entity/audit-log/AuditLog';
import type { Organization } from '../../entity/organization/Organization';
import { organizationDelete } from './OrganizationDelete';

const runtime = {
  nowIso: () => '2026-01-01T00:00:00.000Z',
  newId: () => 'audit-id',
  newSecret: () => 's',
  hashSecret: async () => 'h',
};
const ORG: Organization = { id: 'org', tenantId: 'tenant-a', parentOrganizationId: null, name: 'Org' };
const NONE = { childOrganizations: 0, members: 0, viewers: 0, knowledgeDocuments: 0, inquiries: 0 };

const setup = (org: Organization | null, usage: typeof NONE) => {
  const removed: string[] = [];
  const audits: AuditLog[] = [];
  const organizationRepository = {
    findById: async () => org,
    usageCount: async () => usage,
    remove: async (id: string) => {
      removed.push(id);
    },
  };
  const auditLogRepository = {
    append: async (log: AuditLog) => {
      audits.push(log);
    },
    listByTenant: async () => [],
  };
  return { removed, audits, run: organizationDelete({ organizationRepository, auditLogRepository, runtime }) };
};

describe('organizationDelete', () => {
  it.each([
    ['child organizations', { ...NONE, childOrganizations: 1 }],
    ['members', { ...NONE, members: 1 }],
    ['viewers', { ...NONE, viewers: 1 }],
    ['knowledge documents', { ...NONE, knowledgeDocuments: 1 }],
    ['inquiries', { ...NONE, inquiries: 1 }],
  ])('rejects an organization used by %s without removing it', async (_name, usage) => {
    const { removed, run } = setup(ORG, usage);
    const result = await run({ actorUserId: 'user-1', tenantId: 'tenant-a', organizationId: 'org' });
    expect(result).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(removed).toEqual([]);
  });

  it('removes an unused organization and records the operation', async () => {
    const { removed, audits, run } = setup(ORG, NONE);
    const result = await run({ actorUserId: 'user-1', tenantId: 'tenant-a', organizationId: 'org' });
    expect(result).toEqual({ ok: true, value: null });
    expect(removed).toEqual(['org']);
    expect(audits.map((log) => log.action)).toEqual(['organization.delete']);
  });

  it("reports another tenant's organization as not found", async () => {
    const { removed, run } = setup({ ...ORG, tenantId: 'tenant-b' }, NONE);
    const result = await run({ actorUserId: 'user-1', tenantId: 'tenant-a', organizationId: 'org' });
    expect(result).toEqual({ ok: false, error: { code: 'not_found' } });
    expect(removed).toEqual([]);
  });
});
