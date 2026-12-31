import { describe, expect, it } from 'vitest';
import { sessionResolver } from './sessionResolver';
import { dependencies, FakeSql } from './testing/HandlerHarness';

const userRow = {
  id: 'user-1',
  tenant_id: 'tenant-1',
  role_id: 'role-1',
  role_kind: 'owner',
  email: 'owner@example.com',
  display_name: 'Owner',
  status: 'active',
};

describe('sessionResolver', () => {
  it.each([
    { name: 'missing session', rows: [], expected: null },
    {
      name: 'active session',
      rows: [
        userRow,
        { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'active', created_at: '2026-01-01' },
        { permission: 'inquiry.read' },
      ],
      expected: 'user-1',
    },
    {
      name: 'suspended tenant',
      rows: [userRow, { id: 'tenant-1', name: 'SAMPLE_KOBO', status: 'suspended', created_at: '2026-01-01' }],
      expected: null,
    },
  ])('resolves $name', async ({ rows, expected }) => {
    const sql = new FakeSql(rows.slice(0, 2), [rows.slice(2)]);
    const resolved = await sessionResolver(dependencies(sql))('token');
    expect(resolved?.user.id ?? null).toBe(expected);
    expect(sql.calls[0]).toEqual({
      method: 'first',
      sql: expect.stringContaining('sessions s'),
      params: ['hash:token', '2026-12-30T00:00:00Z'],
    });
  });
});
