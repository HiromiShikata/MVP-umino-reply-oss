import { describe, expect, it } from 'vitest';
import {
  createFixtureDatabase,
  ORG_DEVELOPMENT,
  ORG_OTHER_TENANT,
  ORG_SALES,
  TENANT_SAMPLE_KOBO,
} from '../../endpoint/rest/testing/AppFixture';
import type { SqlClient, SqlValue } from '../SqlClient';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1OrganizationRepository } from './D1OrganizationRepository';

const fakeSql = (rows: unknown[]) => {
  const calls: { sql: string; params: readonly SqlValue[] }[] = [];
  const sql: SqlClient = {
    async all<T>(statement: string, params = []) {
      calls.push({ sql: statement, params });
      return rows as T[];
    },
    async first<T>() {
      return null as T | null;
    },
    async run() {},
  };
  return { calls, sql };
};

describe('d1OrganizationRepository', () => {
  it.each([
    {
      tenantId: 'tenant-1',
      rows: [{ id: 'org-1', tenant_id: 'tenant-1', parent_organization_id: null, name: 'Operations' }],
      expected: [{ id: 'org-1', tenantId: 'tenant-1', parentOrganizationId: null, name: 'Operations' }],
    },
    {
      tenantId: 'tenant-2',
      rows: [],
      expected: [],
    },
  ])('lists and maps organizations for $tenantId', async ({ tenantId, rows, expected }) => {
    const fake = fakeSql(rows);
    expect(await d1OrganizationRepository(fake.sql).listByTenant(tenantId)).toEqual(expected);
    expect(fake.calls).toEqual([
      {
        sql: 'SELECT id,tenant_id,parent_organization_id,name FROM organizations WHERE tenant_id = ? ORDER BY name,id',
        params: [tenantId],
      },
    ]);
  });

  it('removes an unused organization and leaves other organizations and settings untouched', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state, organization_id)
      VALUES ('widget-sales', '${TENANT_SAMPLE_KOBO}', 'site-sales', '[]', 'accepting', '${ORG_SALES}');
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text, organization_id)
      VALUES ('phone-sales', '${TENANT_SAMPLE_KOBO}', NULL, '{}', '', NULL, '', '', '', '${ORG_SALES}');
    `);

    await d1OrganizationRepository(nodeSqliteClient(db)).remove(ORG_DEVELOPMENT);

    expect(db.prepare('SELECT id FROM organizations WHERE id = ?').get(ORG_DEVELOPMENT)).toBeUndefined();
    expect(db.prepare('SELECT id FROM organizations WHERE id = ?').get(ORG_SALES)).toEqual({ id: ORG_SALES });
    expect(db.prepare('SELECT id FROM organizations WHERE id = ?').get(ORG_OTHER_TENANT)).toEqual({
      id: ORG_OTHER_TENANT,
    });
    expect(db.prepare('SELECT organization_id FROM web_widgets WHERE id = ?').get('widget-sales')).toEqual({
      organization_id: ORG_SALES,
    });
    expect(db.prepare('SELECT organization_id FROM phone_lines WHERE id = ?').get('phone-sales')).toEqual({
      organization_id: ORG_SALES,
    });
  });

  it('returns a web widget organization setting to unassigned when the organization is removed', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state, organization_id)
      VALUES ('widget-development', '${TENANT_SAMPLE_KOBO}', 'site-development', '[]', 'accepting', '${ORG_DEVELOPMENT}');
    `);

    await d1OrganizationRepository(nodeSqliteClient(db)).remove(ORG_DEVELOPMENT);

    expect(db.prepare('SELECT organization_id FROM web_widgets WHERE id = ?').get('widget-development')).toEqual({
      organization_id: null,
    });
  });

  it('returns a phone line organization setting to unassigned when the organization is removed', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text, organization_id)
      VALUES ('phone-development', '${TENANT_SAMPLE_KOBO}', NULL, '{}', '', NULL, '', '', '', '${ORG_DEVELOPMENT}');
    `);

    await d1OrganizationRepository(nodeSqliteClient(db)).remove(ORG_DEVELOPMENT);

    expect(db.prepare('SELECT organization_id FROM phone_lines WHERE id = ?').get('phone-development')).toEqual({
      organization_id: null,
    });
  });
});
