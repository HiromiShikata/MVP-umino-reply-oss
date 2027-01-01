import { describe, expect, it } from 'vitest';
import { formatAuditLogQuery, parseAuditLogQuery } from './AuditLogQuery';

describe('AuditLogQuery', () => {
  it('parses, formats, clamps, and round-trips audit-log queries', () => {
    const cases = [
      {
        name: 'uses null filters and default paging for an empty search',
        run: () => parseAuditLogQuery(''),
        expected: { from: null, to: null, actorUserId: null, action: null, limit: 50, offset: 0 },
      },
      {
        name: 'keeps real calendar dates and all explicit filters',
        run: () =>
          parseAuditLogQuery('?from=2026-02-28&to=2026-03-01&actorUserId=user-1&action=updated&limit=25&offset=10'),
        expected: {
          from: '2026-02-28',
          to: '2026-03-01',
          actorUserId: 'user-1',
          action: 'updated',
          limit: 25,
          offset: 10,
        },
      },
      {
        name: 'rejects malformed and impossible calendar dates',
        run: () => parseAuditLogQuery('from=2026-02-29&to=2026-13-01'),
        expected: { from: null, to: null, actorUserId: null, action: null, limit: 50, offset: 0 },
      },
      {
        name: 'clamps limits to one through one hundred and defaults a negative offset',
        run: () => parseAuditLogQuery('limit=0&offset=-4'),
        expected: { from: null, to: null, actorUserId: null, action: null, limit: 1, offset: 0 },
      },
      {
        name: 'clamps an over-limit page size',
        run: () => parseAuditLogQuery('limit=101&offset=3'),
        expected: { from: null, to: null, actorUserId: null, action: null, limit: 100, offset: 3 },
      },
      {
        name: 'omits null and default values when formatting',
        run: () => formatAuditLogQuery({ from: null, to: null, actorUserId: null, action: null, limit: 50, offset: 0 }),
        expected: '',
      },
      {
        name: 'formats every non-default value as a URL query string',
        run: () =>
          formatAuditLogQuery({
            from: '2026-02-28',
            to: '2026-03-01',
            actorUserId: 'user-1',
            action: 'role changed',
            limit: 100,
            offset: 10,
          }),
        expected: '?from=2026-02-28&to=2026-03-01&actorUserId=user-1&action=role+changed&limit=100&offset=10',
      },
      {
        name: 'round-trips every valid query',
        run: () => {
          const query = {
            from: '2024-02-29',
            to: '2024-12-31',
            actorUserId: 'actor/1',
            action: 'login succeeded',
            limit: 1,
            offset: 7,
          };
          return parseAuditLogQuery(formatAuditLogQuery(query));
        },
        expected: {
          from: '2024-02-29',
          to: '2024-12-31',
          actorUserId: 'actor/1',
          action: 'login succeeded',
          limit: 1,
          offset: 7,
        },
      },
    ];

    for (const testCase of cases) {
      expect(testCase.run(), testCase.name).toEqual(testCase.expected);
    }
  });
});
