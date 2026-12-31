import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  ORG_DEVELOPMENT,
  ORG_HQ,
  ORG_OTHER_TENANT,
  ORG_PRODUCTION,
  ROLE_OWNER_SAMPLE_KOBO,
  ROLE_STAFF,
  signIn,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
  USER_OTHER_OWNER,
  USER_STAFF,
} from './testing/AppFixture';

const jsonRequest = (app: Parameters<typeof signIn>[0], method: string, path: string, body: unknown, cookie?: string) =>
  app.request(path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

const rolePermissions = (db: DatabaseSync, roleId: string, permissions: string[]) => {
  for (const permission of permissions) {
    db.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').run(roleId, permission);
  }
};

describe('user read', () => {
  it.each([
    ['owner reads staff', 'owner@example.com', USER_STAFF, 200, 'ok'],
    ['unknown user', 'owner@example.com', 'unknown-user', 404, 'not_found'],
    ['user from another tenant', 'owner@example.com', 'user-other-owner', 404, 'not_found'],
    ['staff lacks permission', 'staff@example.com', USER_STAFF, 403, 'forbidden'],
  ])('handles %s', async (_name, email, userId, status, code) => {
    const { app, db } = await createFixtureApp();
    db.prepare('INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)').run(
      USER_STAFF,
      ORG_PRODUCTION,
    );
    const cookie = await signIn(app, email);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${userId}`, {
      headers: { cookie },
    });
    expect(response.status).toBe(status);
    if (status === 200) {
      await expect(response.json()).resolves.toMatchObject({
        user: {
          id: USER_STAFF,
          email: 'staff@example.com',
          displayName: '担当者',
          roleId: ROLE_STAFF,
          roleKind: 'custom',
          status: 'active',
        },
        organizationIds: [ORG_PRODUCTION],
        viewableOrganizationIds: [ORG_PRODUCTION],
      });
    } else {
      await expect(response.json()).resolves.toMatchObject({ error: { code } });
    }
  });

  it('refuses an unauthenticated read', async () => {
    const { app } = await createFixtureApp();
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'unauthenticated' } });
  });
});

describe('user update', () => {
  it('replaces memberships and role, and the following read reports the replacement', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const updated = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`,
      {
        roleId: ROLE_STAFF,
        status: 'active',
        organizationIds: [ORG_HQ, ORG_DEVELOPMENT],
        viewableOrganizationIds: [ORG_DEVELOPMENT],
      },
      cookie,
    );
    expect(updated.status).toBe(200);
    await expect(updated.json()).resolves.toMatchObject({
      organizationIds: [ORG_HQ, ORG_DEVELOPMENT],
      viewableOrganizationIds: [ORG_DEVELOPMENT],
    });
    const read = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`, {
      headers: { cookie },
    });
    await expect(read.json()).resolves.toMatchObject({
      organizationIds: [ORG_HQ, ORG_DEVELOPMENT],
      viewableOrganizationIds: [ORG_DEVELOPMENT],
    });
  });

  it.each([
    ['cross-tenant organization', [ORG_OTHER_TENANT], [ORG_PRODUCTION]],
    ['unknown viewable organization', [ORG_PRODUCTION], ['unknown-org']],
  ])('rejects %s and leaves the user unchanged', async (_name, organizationIds, viewableOrganizationIds) => {
    const { app, db } = await createFixtureApp();
    db.prepare('INSERT INTO user_organizations (user_id, organization_id) VALUES (?, ?)').run(
      USER_STAFF,
      ORG_PRODUCTION,
    );
    const cookie = await signIn(app, 'owner@example.com');
    const response = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`,
      { roleId: ROLE_STAFF, status: 'active', organizationIds, viewableOrganizationIds },
      cookie,
    );
    expect(response.status).toBe(400);
    const read = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`, {
      headers: { cookie },
    });
    await expect(read.json()).resolves.toMatchObject({
      organizationIds: [ORG_PRODUCTION],
      viewableOrganizationIds: [ORG_PRODUCTION],
    });
  });

  it('invalidates an existing session while suspended and restores it when active', async () => {
    const { app } = await createFixtureApp();
    const ownerCookie = await signIn(app, 'owner@example.com');
    const staffCookie = await signIn(app, 'staff@example.com');
    const path = `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`;
    expect(
      (
        await jsonRequest(
          app,
          'PUT',
          path,
          {
            roleId: ROLE_STAFF,
            status: 'suspended',
            organizationIds: [ORG_PRODUCTION],
            viewableOrganizationIds: [ORG_PRODUCTION],
          },
          ownerCookie,
        )
      ).status,
    ).toBe(200);
    expect((await app.request('/api/v1/session', { headers: { cookie: staffCookie } })).status).toBe(401);
    expect(
      (
        await jsonRequest(
          app,
          'PUT',
          path,
          {
            roleId: ROLE_STAFF,
            status: 'active',
            organizationIds: [ORG_PRODUCTION],
            viewableOrganizationIds: [ORG_PRODUCTION],
          },
          ownerCookie,
        )
      ).status,
    ).toBe(200);
    expect((await app.request('/api/v1/session', { headers: { cookie: staffCookie } })).status).toBe(200);
  });

  it('protects the last active owner, while allowing a tenant with another active owner', async () => {
    const { app, db } = await createFixtureApp();
    const ownerCookie = await signIn(app, 'owner@example.com');
    db.prepare(
      "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES (?, ?, ?, ?, ?, ?, 'active')",
    ).run('user-owner-2', TENANT_SAMPLE_KOBO, ROLE_OWNER_SAMPLE_KOBO, 'owner2@example.com', 'Owner 2', 'hash');
    const secondOwnerSuspension = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/user-owner-2`,
      { roleId: ROLE_OWNER_SAMPLE_KOBO, status: 'suspended', organizationIds: [], viewableOrganizationIds: [] },
      ownerCookie,
    );
    expect(secondOwnerSuspension.status).toBe(200);
    const lastOwnerSuspension = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${'user-owner'}`,
      { roleId: ROLE_OWNER_SAMPLE_KOBO, status: 'suspended', organizationIds: [], viewableOrganizationIds: [] },
      ownerCookie,
    );
    expect(lastOwnerSuspension.status).toBe(409);
    expect(db.prepare('SELECT status FROM users WHERE id = ?').get('user-owner')).toMatchObject({ status: 'active' });
    const lastOwnerRoleChange = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${'user-owner'}`,
      { roleId: ROLE_STAFF, status: 'active', organizationIds: [], viewableOrganizationIds: [] },
      ownerCookie,
    );
    expect(lastOwnerRoleChange.status).toBe(409);
    expect(db.prepare('SELECT role_id FROM users WHERE id = ?').get('user-owner')).toMatchObject({
      role_id: ROLE_OWNER_SAMPLE_KOBO,
    });
  });

  it('does not count a suspended owner when protecting the last active owner', async () => {
    const { app, db } = await createFixtureApp();
    db.prepare(
      "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES (?, ?, ?, ?, ?, ?, 'suspended')",
    ).run('user-owner-2', TENANT_SAMPLE_KOBO, ROLE_OWNER_SAMPLE_KOBO, 'owner2@example.com', 'Owner 2', 'hash');
    const cookie = await signIn(app, 'owner@example.com');
    const response = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/user-owner`,
      { roleId: ROLE_OWNER_SAMPLE_KOBO, status: 'suspended', organizationIds: [], viewableOrganizationIds: [] },
      cookie,
    );
    expect(response.status).toBe(409);
  });
});

describe('owner protection for non-owner users', () => {
  it.each([
    ['changes an owner role', ROLE_STAFF, 'active'],
    ['suspends an owner', ROLE_OWNER_SAMPLE_KOBO, 'suspended'],
    ['demotes an owner', ROLE_STAFF, 'active'],
  ])('rejects a permissioned non-owner when it %s', async (_name, roleId, status) => {
    const { app, db } = await createFixtureApp();
    db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
      'role-manager',
      TENANT_SAMPLE_KOBO,
      'Manager',
    );
    db.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').run(
      'role-manager',
      'UserOrganizationManagement',
    );
    db.prepare('UPDATE users SET role_id = ? WHERE id = ?').run('role-manager', USER_STAFF);
    const cookie = await signIn(app, 'staff@example.com');
    const response = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/user-owner`,
      { roleId, status, organizationIds: [], viewableOrganizationIds: [] },
      cookie,
    );
    expect(response.status).toBe(403);
    expect(db.prepare('SELECT role_id, status FROM users WHERE id = ?').get('user-owner')).toMatchObject({
      role_id: ROLE_OWNER_SAMPLE_KOBO,
      status: 'active',
    });
  });

  it('rejects a permissioned non-owner when giving a non-owner the owner role', async () => {
    const { app, db } = await createFixtureApp();
    db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
      'role-manager',
      TENANT_SAMPLE_KOBO,
      'Manager',
    );
    db.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').run(
      'role-manager',
      'UserOrganizationManagement',
    );
    db.prepare('UPDATE users SET role_id = ? WHERE id = ?').run('role-manager', USER_STAFF);
    const cookie = await signIn(app, 'staff@example.com');
    const response = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`,
      { roleId: ROLE_OWNER_SAMPLE_KOBO, status: 'active', organizationIds: [], viewableOrganizationIds: [] },
      cookie,
    );
    expect(response.status).toBe(403);
    expect(db.prepare('SELECT role_id FROM users WHERE id = ?').get(USER_STAFF)).toMatchObject({
      role_id: 'role-manager',
    });
  });

  it.each([['active'], ['suspended']])(
    'rejects a permissioned non-owner from changing an owner to its own role when the tenant has another active owner (%s)',
    async (status) => {
      const { app, db } = await createFixtureApp();
      db.prepare(
        "INSERT INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES (?, ?, ?, ?, ?, ?, 'active')",
      ).run('user-owner-2', TENANT_SAMPLE_KOBO, ROLE_OWNER_SAMPLE_KOBO, 'owner2@example.com', 'Owner 2', 'hash');
      db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
        'role-manager',
        TENANT_SAMPLE_KOBO,
        'Manager',
      );
      db.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').run(
        'role-manager',
        'UserOrganizationManagement',
      );
      db.prepare('UPDATE users SET role_id = ? WHERE id = ?').run('role-manager', USER_STAFF);
      const cookie = await signIn(app, 'staff@example.com');
      const response = await jsonRequest(
        app,
        'PUT',
        `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/user-owner`,
        { roleId: 'role-manager', status, organizationIds: [], viewableOrganizationIds: [] },
        cookie,
      );
      expect(response.status).toBe(403);
      expect(db.prepare('SELECT role_id, status FROM users WHERE id = ?').get('user-owner')).toMatchObject({
        role_id: ROLE_OWNER_SAMPLE_KOBO,
        status: 'active',
      });
    },
  );
});

describe('permission grant rules', () => {
  it.each([
    ['granting a role with a permission the actor lacks', ['UserOrganizationManagement', 'ResponseSettings'], 403],
    ['granting a subset role', ['UserOrganizationManagement'], 200],
  ])('handles %s', async (_name, targetPermissions, status) => {
    const { app, db } = await createFixtureApp();
    db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
      'role-target',
      TENANT_SAMPLE_KOBO,
      'Target',
    );
    rolePermissions(db, 'role-target', targetPermissions);
    db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
      'role-actor',
      TENANT_SAMPLE_KOBO,
      'Actor',
    );
    rolePermissions(db, 'role-actor', ['UserOrganizationManagement']);
    db.prepare('UPDATE users SET role_id = ? WHERE id = ?').run('role-actor', 'user-owner');
    const cookie = await signIn(app, 'owner@example.com');
    const response = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`,
      {
        roleId: 'role-target',
        status: 'active',
        organizationIds: [ORG_PRODUCTION],
        viewableOrganizationIds: [ORG_PRODUCTION],
      },
      cookie,
    );
    expect(response.status).toBe(status);
  });

  it('does not let a non-owner grant the owner role', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'staff@example.com');
    const response = await jsonRequest(
      app,
      'PUT',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/users/${USER_STAFF}`,
      { roleId: ROLE_OWNER_SAMPLE_KOBO, status: 'active', organizationIds: [], viewableOrganizationIds: [] },
      cookie,
    );
    expect(response.status).toBe(403);
  });

  it('rejects an invitation role the actor cannot grant without a row or mail', async () => {
    const { app, db, mail } = await createFixtureApp();
    const cookie = await signIn(app, 'staff@example.com');
    const response = await jsonRequest(
      app,
      'POST',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/invitations`,
      { email: 'new@example.com', roleId: ROLE_OWNER_SAMPLE_KOBO },
      cookie,
    );
    expect(response.status).toBe(403);
    expect(db.prepare('SELECT COUNT(*) AS count FROM invitations').get()).toMatchObject({ count: 0 });
    expect(mail.sent).toHaveLength(0);
  });

  it.each([
    ['with ResponseSettings', ['RoleManagement', 'ResponseSettings'], 403],
    ['without ResponseSettings', ['RoleManagement'], 201],
  ])('applies grant rule to role creation %s', async (_name, permissions, status) => {
    const { app, db } = await createFixtureApp();
    db.prepare("INSERT INTO roles (id, tenant_id, kind, name) VALUES (?, ?, 'custom', ?)").run(
      'role-creator',
      TENANT_SAMPLE_KOBO,
      'Creator',
    );
    rolePermissions(db, 'role-creator', ['RoleManagement']);
    db.prepare('UPDATE users SET role_id = ? WHERE id = ?').run('role-creator', 'user-owner');
    const cookie = await signIn(app, 'owner@example.com');
    const response = await jsonRequest(
      app,
      'POST',
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles`,
      { name: 'New role', permissions },
      cookie,
    );
    expect(response.status).toBe(status);
  });
});

describe('user endpoint tenant isolation', () => {
  it('returns not_found for another tenant', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, 'owner@example.com');
    const response = await app.request(`/api/v1/tenants/${TENANT_OTHER}/users/${USER_OTHER_OWNER}`, {
      headers: { cookie },
    });
    expect(response.status).toBe(404);
  });
});
