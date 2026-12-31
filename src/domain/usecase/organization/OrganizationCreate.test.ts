import { describe, expect, it } from 'vitest';
import type { AuditLog } from '../../entity/audit-log/AuditLog';
import type { Organization } from '../../entity/organization/Organization';
import { organizationCreate } from './OrganizationCreate';

const runtime = {
  nowIso: () => '2026-01-01T00:00:00.000Z',
  newId: () => 'new-id',
  newSecret: () => 's',
  hashSecret: async () => 'h',
};

const setup = (parent: Organization | null) => {
  const inserted: Organization[] = [];
  const audits: AuditLog[] = [];
  const organizationRepository = {
    findById: async () => parent,
    insert: async (organization: Organization) => {
      inserted.push(organization);
      return organization;
    },
  };
  const auditLogRepository = {
    append: async (log: AuditLog) => {
      audits.push(log);
    },
    listByTenant: async () => [],
  };
  const create = organizationCreate({ organizationRepository, auditLogRepository, runtime });
  return { create, inserted, audits };
};

const PARENT: Organization = { id: 'parent', tenantId: 'tenant-a', parentOrganizationId: null, name: 'Parent' };

describe('organizationCreate', () => {
  it.each([
    ['trims a valid name', '  Sales  ', 'Sales'],
    ['accepts a sixty-character name', 'a'.repeat(60), 'a'.repeat(60)],
  ])('%s and records the operation', async (_name, inputName, expectedName) => {
    const { create, inserted, audits } = setup(null);
    const result = await create({
      actorUserId: 'user-1',
      tenantId: 'tenant-a',
      name: inputName,
      parentOrganizationId: null,
    });
    expect(result).toEqual({
      ok: true,
      value: { id: 'new-id', tenantId: 'tenant-a', parentOrganizationId: null, name: expectedName },
    });
    expect(inserted).toHaveLength(1);
    expect(audits.map((log) => log.action)).toEqual(['organization.create']);
  });

  it.each(['', ' ', 'a'.repeat(61)])('rejects a name of invalid length without writing', async (name) => {
    const { create, inserted } = setup(null);
    const result = await create({ actorUserId: 'user-1', tenantId: 'tenant-a', name, parentOrganizationId: null });
    expect(result).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
    expect(inserted).toEqual([]);
  });

  it('rejects a parent of another tenant as not found without writing', async () => {
    const { create, inserted } = setup({ ...PARENT, tenantId: 'tenant-b' });
    const result = await create({
      actorUserId: 'user-1',
      tenantId: 'tenant-a',
      name: 'x',
      parentOrganizationId: 'parent',
    });
    expect(result).toEqual({ ok: false, error: { code: 'not_found' } });
    expect(inserted).toEqual([]);
  });
});
