import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../entity/audit-log/AuditLog';
import type { Organization } from '../../entity/organization/Organization';
import { organizationUpdate } from './OrganizationUpdate';

const runtime = {
  nowIso: () => '2026-01-01T00:00:00.000Z',
  newId: () => 'audit-id',
  newSecret: () => 's',
  hashSecret: async () => 'h',
};
const TREE: Organization[] = [
  { id: 'root', tenantId: 'tenant-a', parentOrganizationId: null, name: 'Root' },
  { id: 'child', tenantId: 'tenant-a', parentOrganizationId: 'root', name: 'Child' },
  { id: 'other', tenantId: 'tenant-b', parentOrganizationId: null, name: 'Other' },
];

const setup = () => {
  const updated: Organization[] = [];
  const audits: AuditLog[] = [];
  const organizationRepository = {
    findById: async (id: string) => TREE.find((organization) => organization.id === id) ?? null,
    listByTenant: async (tenantId: string) => TREE.filter((organization) => organization.tenantId === tenantId),
    update: async (organization: Organization) => {
      updated.push(organization);
      return organization;
    },
  };
  const auditLogRepository = {
    append: async (log: AuditLog) => {
      audits.push(log);
    },
    listByTenant: async () => [],
  };
  return { updated, audits, run: organizationUpdate({ organizationRepository, auditLogRepository, runtime }) };
};

describe('organizationUpdate', () => {
  it('renames an organization and records the operation', async () => {
    const { updated, audits, run } = setup();
    const result = await run({
      actorUserId: 'user-1',
      tenantId: 'tenant-a',
      organizationId: 'child',
      name: ' Sales ',
      parentOrganizationId: 'root',
    });
    expect(result).toMatchObject({ ok: true, value: { id: 'child', name: 'Sales', parentOrganizationId: 'root' } });
    expect(updated).toHaveLength(1);
    expect(audits.map((log) => log.action)).toEqual(['organization.update']);
  });

  it('rejects making an organization a child of its own descendant without writing', async () => {
    const { updated, run } = setup();
    const result = await run({
      actorUserId: 'user-1',
      tenantId: 'tenant-a',
      organizationId: 'root',
      name: 'Root',
      parentOrganizationId: 'child',
    });
    expect(result).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
    expect(updated).toEqual([]);
  });

  it("reports another tenant's organization as not found", async () => {
    const { updated, run } = setup();
    const result = await run({
      actorUserId: 'user-1',
      tenantId: 'tenant-a',
      organizationId: 'other',
      name: 'X',
      parentOrganizationId: null,
    });
    expect(result).toEqual({ ok: false, error: { code: 'not_found' } });
    expect(updated).toEqual([]);
  });
});
