import { describe, expect, it } from 'vitest';
import { sessionUserView } from './sessionUserView';
import { FakeSql, session } from './testing/HandlerHarness';

describe('sessionUserView', () => {
  it('maps the user, role and tenant rows', async () => {
    const view = await sessionUserView(
      new FakeSql(
        [
          { id: 'role-1', tenant_id: 'tenant-1', kind: 'owner', name: 'Owner' },
          { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' },
        ],
        [],
      ),
    )(session);
    expect(view).toEqual({
      id: 'user-1',
      email: 'owner@example.com',
      displayName: 'Owner',
      roleKind: 'owner',
      roleName: 'Owner',
      tenantId: 'tenant-1',
      tenantName: 'SAMPLE_KOBO',
      permissions: [],
    });
  });

  it('uses empty names when related rows are absent', async () => {
    const rootSession = { ...session, user: { ...session.user, tenantId: null } };
    expect(await sessionUserView(new FakeSql([]))(rootSession)).toEqual({
      id: 'user-1',
      email: 'owner@example.com',
      displayName: 'Owner',
      roleKind: 'owner',
      roleName: '',
      tenantId: null,
      tenantName: null,
      permissions: [],
    });
  });
});
