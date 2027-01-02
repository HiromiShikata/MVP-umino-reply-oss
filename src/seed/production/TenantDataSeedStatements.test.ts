import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS_PATH } from '../../adapter/endpoint/rest/testing/AppFixture';
import { PERMISSIONS } from '../../domain/entity/permission/Permission';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import { type TenantData, TenantDataSchema } from './TenantData';
import { tenantDataSeedStatements } from './TenantDataSeedStatements';

const emptyMigratedDatabase = (): DatabaseSync => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const name of readdirSync(MIGRATIONS_PATH)
    .filter((file) => file.endsWith('.sql'))
    .sort()) {
    db.exec(readFileSync(resolve(MIGRATIONS_PATH, name), 'utf8'));
  }
  return db;
};

const sampleData: unknown = JSON.parse(
  readFileSync(resolve(__dirname, '../../../scripts/data/sample-tenant-data.json'), 'utf8'),
);

let secretIndex = 0;
const runtime: RuntimePort = {
  nowIso: () => '2026-12-31T00:00:00.000Z',
  newId: () => `generated-${++secretIndex}`,
  newSecret: () => `secret-${++secretIndex}`,
  hashSecret: async (value) => `hash:${value}`,
};

const statementsFor = (data: TenantData) =>
  tenantDataSeedStatements({
    data,
    productName: 'Example Reply',
    now: '2026-12-31T00:00:00.000Z',
    superAdminEmail: 'superadmin@example.test',
    ownerEmail: 'owner@example.test',
    runtime,
  });

const counts = (db: DatabaseSync) => {
  const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  return {
    tenants: count('tenants'),
    roles: count('roles'),
    rolePermissions: count('role_permissions'),
    knowledgeDocuments: count('knowledge_documents'),
    botProfiles: count('bot_profiles'),
    webWidgets: count('web_widgets'),
    phoneLines: count('phone_lines'),
    unsentInvitations: count('unsent_invitations'),
  };
};

describe('sample tenant data', () => {
  it('matches the format the seed accepts', () => {
    expect(TenantDataSchema.safeParse(sampleData).success).toBe(true);
  });
});

describe('tenantDataSeedStatements', () => {
  it('writes the tenant, roles, documents, settings and invitations from the data', () => {
    const data = TenantDataSchema.parse(sampleData);
    const db = emptyMigratedDatabase();
    for (const statement of statementsFor(data)) db.exec(statement);
    expect(counts(db)).toEqual({
      tenants: 1,
      roles: 3,
      rolePermissions: PERMISSIONS.length + 1,
      knowledgeDocuments: data.knowledgeDocuments.length,
      botProfiles: 1,
      webWidgets: 1,
      phoneLines: 1,
      unsentInvitations: 2,
    });
    const bot = db.prepare('SELECT bot_name, company_name FROM bot_profiles').get() as Record<string, string>;
    expect(bot).toEqual({ bot_name: 'Example Reply', company_name: data.botProfile.companyName });
    const widget = db.prepare('SELECT id, site_code, allowed_origins_json FROM web_widgets').get();
    expect(widget).toEqual({
      id: 'widget-sample-kobo',
      site_code: data.webWidget.siteCode,
      allowed_origins_json: JSON.stringify([data.webWidget.allowedOrigin]),
    });
  });

  it('keeps the same rows when run a second time', () => {
    const data = TenantDataSchema.parse(sampleData);
    const db = emptyMigratedDatabase();
    for (const statement of statementsFor(data)) db.exec(statement);
    const first = counts(db);
    for (const statement of statementsFor(data)) db.exec(statement);
    expect(counts(db)).toEqual(first);
  });

  it('refuses the same address for the super admin and the owner', () => {
    const data = TenantDataSchema.parse(sampleData);
    expect(() =>
      tenantDataSeedStatements({
        data,
        productName: 'Example Reply',
        now: '2026-12-31T00:00:00.000Z',
        superAdminEmail: 'same@example.test',
        ownerEmail: 'SAME@example.test',
        runtime,
      }),
    ).toThrow('Invitation emails must differ');
  });
});
