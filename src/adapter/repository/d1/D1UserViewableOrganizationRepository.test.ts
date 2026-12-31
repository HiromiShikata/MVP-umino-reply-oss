import { describe, expect, it } from 'vitest';
import type { SqlClient, SqlValue } from '../SqlClient';
import { d1UserViewableOrganizationRepository } from './D1UserViewableOrganizationRepository';

const fakeSql = (rows: unknown[] = []) => {
  const calls: { sql: string; params: readonly SqlValue[] }[] = [];
  const sql: SqlClient = {
    async all<T>(statement: string, params = []) {
      calls.push({ sql: statement, params });
      return rows as T[];
    },
    async first<T>() {
      return null as T | null;
    },
    async run(statement: string, params = []) {
      calls.push({ sql: statement, params });
    },
  };
  return { calls, sql };
};

describe('d1UserViewableOrganizationRepository', () => {
  it('lists organization ids in database order', async () => {
    const fake = fakeSql([{ organization_id: 'org-1' }, { organization_id: 'org-2' }]);
    expect(await d1UserViewableOrganizationRepository(fake.sql).listOrganizationIdsByUser('user-1')).toEqual([
      'org-1',
      'org-2',
    ]);
    expect(fake.calls).toEqual([
      {
        sql: 'SELECT organization_id FROM user_viewable_organizations WHERE user_id = ? ORDER BY organization_id',
        params: ['user-1'],
      },
    ]);
  });

  it.each([
    { userId: 'user-1', organizationIds: ['org-2', 'org-1'] },
    { userId: 'user-2', organizationIds: [] },
  ])('replaces all rows for $userId', async ({ userId, organizationIds }) => {
    const fake = fakeSql();
    await d1UserViewableOrganizationRepository(fake.sql).replaceForUser(userId, organizationIds);
    expect(fake.calls).toEqual([
      { sql: 'DELETE FROM user_viewable_organizations WHERE user_id = ?', params: [userId] },
      ...organizationIds.map((organizationId) => ({
        sql: 'INSERT INTO user_viewable_organizations (user_id, organization_id) VALUES (?, ?)',
        params: [userId, organizationId],
      })),
    ]);
  });
});
