import { describe, expect, it } from 'vitest';
import { dependencies, FakeSql, getHandler, invokeHandler } from './testing/HandlerHarness';
import { userHandlers } from './userHandlers';

describe('userHandlers', () => {
  it('filters super admins and serializes user summaries', async () => {
    const sql = new FakeSql(
      [],
      [
        [
          {
            id: 'admin',
            email: 'admin@example.com',
            display_name: 'Admin',
            role_id: 'role-admin',
            role_kind: 'superAdmin',
            status: 'active',
          },
          {
            id: 'staff',
            email: 'staff@example.com',
            display_name: 'Staff',
            role_id: 'role-staff',
            role_kind: 'custom',
            status: 'active',
          },
        ],
      ],
    );
    const response = await invokeHandler(getHandler(userHandlers(dependencies(sql)), 'user.list'), {
      path: '/tenants/tenant-1/users',
      route: '/tenants/:tenantId/users',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      users: [
        {
          id: 'staff',
          email: 'staff@example.com',
          displayName: 'Staff',
          roleId: 'role-staff',
          roleKind: 'custom',
          status: 'active',
          roleName: '',
          organizationNames: [],
        },
      ],
    });
    expect(sql.calls[0]?.params).toEqual(['tenant-1']);
  });
});
