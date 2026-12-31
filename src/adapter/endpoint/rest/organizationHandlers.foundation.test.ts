import { describe, expect, it } from 'vitest';
import { organizationHandlers } from './organizationHandlers';
import { dependencies, FakeSql, getHandler, invokeHandler, session } from './testing/HandlerHarness';

describe('organizationHandlers', () => {
  it('requires authentication', async () => {
    const response = await invokeHandler(
      getHandler(organizationHandlers(dependencies(new FakeSql([]))), 'organization.list'),
    );
    expect(response.status).toBe(401);
  });

  it.each([
    {
      actor: session.actor,
      visible: [{ id: 'org-1', tenant_id: 'tenant-1', parent_organization_id: null, name: 'Root' }],
    },
    { actor: { ...session.actor, tenantId: null }, visible: [] },
  ])('returns viewable organizations', async ({ actor, visible }) => {
    const currentSession = { ...session, actor, user: { ...session.user, tenantId: actor.tenantId } };
    const sql = new FakeSql([], [visible]);
    const response = await invokeHandler(getHandler(organizationHandlers(dependencies(sql)), 'organization.list'), {
      session: currentSession,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      organizations: visible.map((row) => ({
        id: row.id,
        name: row.name,
        parentOrganizationId: row.parent_organization_id,
        userCount: 0,
      })),
    });
  });
});
