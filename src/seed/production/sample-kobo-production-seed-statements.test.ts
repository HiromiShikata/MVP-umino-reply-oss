import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS_PATH } from '../../adapter/endpoint/rest/testing/AppFixture';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import {
  productionAccessSeedStatements,
  productionSeedStatements,
  SAMPLE_KOBO_PRODUCTION_TENANT_ID,
} from './sample-kobo-production-seed-statements';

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

const input = { tenantId: SAMPLE_KOBO_PRODUCTION_TENANT_ID, now: '2026-12-31T00:00:00.000Z' };

let secretIndex = 0;
const runtime: RuntimePort = {
  nowIso: () => input.now,
  newId: () => `generated-${++secretIndex}`,
  newSecret: () => `secret-${++secretIndex}`,
  hashSecret: async (value) => `hash:${value}`,
};

const counts = (db: DatabaseSync) => ({
  tenants: (db.prepare('SELECT COUNT(*) AS n FROM tenants').get() as { n: number }).n,
  roles: (db.prepare('SELECT COUNT(*) AS n FROM roles').get() as { n: number }).n,
  knowledgeDocuments: (db.prepare('SELECT COUNT(*) AS n FROM knowledge_documents').get() as { n: number }).n,
  users: (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n,
  organizations: (db.prepare('SELECT COUNT(*) AS n FROM organizations').get() as { n: number }).n,
});

describe('productionSeedStatements', () => {
  it('registers the tenant, roles and 15 answer documents, and nothing else', async () => {
    const db = emptyMigratedDatabase();
    for (const statement of productionSeedStatements(input)) db.exec(statement);
    expect(counts(db)).toEqual({ tenants: 1, roles: 3, knowledgeDocuments: 15, users: 0, organizations: 0 });
  });

  it('does not duplicate rows when run a second time', async () => {
    const db = emptyMigratedDatabase();
    for (const statement of productionSeedStatements(input)) db.exec(statement);
    const first = counts(db);
    for (const statement of productionSeedStatements(input)) db.exec(statement);
    expect(counts(db)).toEqual(first);
  });
});

describe('productionAccessSeedStatements', () => {
  const access = () =>
    productionAccessSeedStatements({
      ...input,
      webOrigin: 'https://sample-kobo.example.com',
      superAdminEmail: ' SuperAdmin@Example.test ',
      ownerEmail: 'Owner@Example.test',
      runtime,
    });

  it('registers the web widget', async () => {
    const db = emptyMigratedDatabase();
    for (const statement of [...productionSeedStatements(input), ...(await access())]) db.exec(statement);
    expect(db.prepare('SELECT site_code, allowed_origins_json, accepting_state FROM web_widgets').get()).toEqual({
      site_code: 'sample-kobo-web',
      allowed_origins_json: '["https://sample-kobo.example.com"]',
      accepting_state: 'accepting',
    });
  });

  it('records an expired invitation again as unsent', async () => {
    const db = emptyMigratedDatabase();
    for (const statement of productionSeedStatements(input)) db.exec(statement);
    db.exec(
      `INSERT INTO invitations (id, tenant_id, email, role_id, token_hash, status, expires_at, created_at) VALUES ('old', '${SAMPLE_KOBO_PRODUCTION_TENANT_ID}', 'owner@example.test', 'role-owner-sample-kobo', 'hash', 'pending', '2026-01-01T00:00:00.000Z', '2025-12-28T00:00:00.000Z')`,
    );
    for (const statement of await access()) db.exec(statement);
    expect(db.prepare("SELECT status FROM invitations WHERE id = 'old'").get()).toEqual({ status: 'expired' });
    expect(db.prepare('SELECT COUNT(*) AS count FROM unsent_invitations').get()).toEqual({ count: 2 });
  });
});
