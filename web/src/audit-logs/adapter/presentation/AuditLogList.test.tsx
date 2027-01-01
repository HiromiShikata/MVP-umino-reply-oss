import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuditLogList } from './AuditLogList';

const query = { from: null, to: null, actorUserId: null, action: null, limit: 50, offset: 0 } as const;

describe('audit log list date filter', () => {
  it('shows each supplied target name and an em dash for a record without a target', () => {
    const targetNames = [
      '利用者',
      '組織',
      '役割',
      'テナント',
      'invite@example.test',
      '文書',
      'ボット',
      '+15550100001',
      'site-code',
    ];
    render(
      <MemoryRouter>
        <AuditLogList
          data={{
            auditLogs: [
              ...targetNames.map((targetName, index) => ({
                id: `target-${index}`,
                actorUserId: 'user-owner',
                actorName: 'オーナー',
                action: 'user.update',
                targetType: 'target',
                targetId: `target-${index}`,
                targetName,
                result: 'success' as const,
                occurredAt: '2026-12-28T00:00:00.000Z',
              })),
              {
                id: 'without-target',
                actorUserId: 'user-owner',
                actorName: 'オーナー',
                action: 'session.create',
                targetType: 'session',
                targetId: null,
                targetName: null,
                result: 'success' as const,
                occurredAt: '2026-12-28T00:00:00.000Z',
              },
            ],
            limit: 50,
            offset: 0,
          }}
          message={null}
          query={query}
        />
      </MemoryRouter>,
    );
    for (const targetName of targetNames) expect(screen.getAllByText(targetName)).toHaveLength(2);
    expect(screen.getByText('—')).toBeTruthy();
  });

  it.each([
    [{ from: '2026-12-28', to: '2026-12-28' }, '12/28〜12/28'],
    [{ from: null, to: null }, '開始日 〜 終了日'],
  ])('renders the period as %s', (period, label) => {
    render(
      <MemoryRouter>
        <AuditLogList data={{ auditLogs: [], limit: 50, offset: 0 }} message={null} query={{ ...query, ...period }} />
      </MemoryRouter>,
    );
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText('mm/dd/yyyy')).toBeNull();
  });

  it('renders each audit-log timestamp in Japan time outside Japan', () => {
    const previousTimezone = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      render(
        <MemoryRouter>
          <AuditLogList
            data={{
              auditLogs: [
                {
                  id: 'log-1',
                  actorUserId: 'user-owner',
                  actorName: 'オーナー',
                  action: 'session.create',
                  targetType: 'session',
                  targetId: null,
                  targetName: null,
                  result: 'success',
                  occurredAt: '2026-12-27T15:30:00.000Z',
                },
              ],
              limit: 50,
              offset: 0,
            }}
            message={null}
            query={query}
          />
        </MemoryRouter>,
      );
      expect(screen.getAllByText('12/28 00:30')).toHaveLength(2);
    } finally {
      if (previousTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = previousTimezone;
    }
  });
});
