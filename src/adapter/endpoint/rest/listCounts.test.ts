import { describe, expect, it } from 'vitest';
import { webCryptoPasswordHasher } from '../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { createApp } from './createApp';
import {
  createFixtureApp,
  createFixtureDatabase,
  FIXTURE_HASH_ITERATIONS,
  FIXTURE_PASSWORD,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_SAMPLE_KOBO,
} from './testing/AppFixture';
import { createInMemoryRecordingFileStore } from './testing/InMemoryRecordingFileStore';

describe('list counts', () => {
  it('includes the number of users for every listed role, including Owner and unassigned roles', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '未使用', permissions: ['InquiryHandling'] }),
    });
    expect(created.status).toBe(201);
    const createdRole = (await created.json()) as { role: { id: string } };

    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`, { headers: { cookie } });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      roles: { id: string; name: string; userCount: number }[];
    };

    expect(body.roles.every((role) => typeof role.userCount === 'number')).toBe(true);
    expect(body.roles).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'role-owner-sample-kobo', name: 'Owner', userCount: 1 }),
        expect.objectContaining({ id: 'role-staff', name: '担当者', userCount: 1 }),
        expect.objectContaining({ id: createdRole.role.id, name: '未使用', userCount: 0 }),
      ]),
    );
  });

  it('matches each tenant list usage with the tenant detail usage for existing and new tenants', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.superAdmin);
    const created = await app.request('/api/v1/admin/tenants', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '新テナント', ownerEmail: 'new-owner@example.test' }),
    });
    expect(created.status).toBe(201);

    const listResponse = await app.request('/api/v1/admin/tenants', { headers: { cookie } });
    expect(listResponse.status).toBe(200);
    const listBody = (await listResponse.json()) as {
      tenants: { id: string; usage: { users: number; inquiries: number; calls: number } }[];
    };

    for (const tenant of listBody.tenants) {
      expect(tenant.usage).toEqual({
        users: expect.any(Number),
        inquiries: expect.any(Number),
        calls: expect.any(Number),
      });
      const detailResponse = await app.request(`/api/v1/admin/tenants/${tenant.id}`, { headers: { cookie } });
      expect(detailResponse.status).toBe(200);
      const detailBody = (await detailResponse.json()) as {
        usage: { users: number; inquiries: number; calls: number };
      };
      expect(tenant.usage).toEqual({
        users: detailBody.usage.users,
        inquiries: detailBody.usage.inquiries,
        calls: detailBody.usage.calls,
      });
    }

    expect(listBody.tenants.find((tenant) => tenant.id === TENANT_SAMPLE_KOBO)?.usage.users).toBeGreaterThan(0);
  });

  it('uses the same number of database statements for one and five organizations', async () => {
    const statementCounts: number[] = [];

    for (const organizationCount of [1, 5]) {
      const { db } = await createFixtureDatabase();
      if (organizationCount === 1) {
        db.exec("DELETE FROM user_viewable_organizations; DELETE FROM organizations WHERE id <> 'org-hq';");
      } else {
        db.exec(
          "INSERT INTO organizations (id, tenant_id, parent_organization_id, name) VALUES ('org-extra', 'tenant-sample-kobo', 'org-hq', '追加');",
        );
      }
      let statementCount = 0;
      const countedDb = new Proxy(db, {
        get(target, property) {
          if (property === 'prepare') {
            return (sql: string) => {
              statementCount += 1;
              return target.prepare(sql);
            };
          }
          const value = Reflect.get(target, property);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
      const app = createApp({
        sql: nodeSqliteClient(countedDb),
        runtime: webCryptoRuntime(),
        passwordHasher: webCryptoPasswordHasher(FIXTURE_HASH_ITERATIONS),
        secureCookies: false,
        publicBaseUrl: 'https://reply.example.test',
        inquiryServiceState: 'released',
        recordings: createInMemoryRecordingFileStore(),
      });
      const cookie = await signIn(app, SIGN_IN_EMAIL.owner, FIXTURE_PASSWORD);
      statementCount = 0;
      const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations`, {
        headers: { cookie },
      });
      expect(response.status).toBe(200);
      statementCounts.push(statementCount);
    }

    expect(statementCounts[0]).toBe(statementCounts[1]);
  });
});
