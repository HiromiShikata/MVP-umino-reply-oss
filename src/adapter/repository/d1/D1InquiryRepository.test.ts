import { describe, expect, it } from 'vitest';
import { createFixtureDatabase, ORG_PRODUCTION, TENANT_SAMPLE_KOBO } from '../../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1InquiryRepository } from './D1InquiryRepository';

const LONG_WORD = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';

const createRepository = async () => {
  const { db } = await createFixtureDatabase();
  db.exec(`
    INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination)
      VALUES ('line-1', '${TENANT_SAMPLE_KOBO}', '+15550100001', '{"open":"09:00","close":"22:00"}', 'x', NULL);
    INSERT INTO inquiries (id, tenant_id, organization_id, channel, status, created_at, phone_line_id) VALUES
      ('inq-long', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'open', '2026-12-29T01:00:00.000Z', 'line-1'),
      ('inq-percent', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'open', '2026-12-29T02:00:00.000Z', 'line-1'),
      ('inq-underscore', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'open', '2026-12-29T03:00:00.000Z', 'line-1'),
      ('inq-backslash', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'open', '2026-12-29T04:00:00.000Z', 'line-1'),
      ('inq-case', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'open', '2026-12-29T05:00:00.000Z', 'line-1'),
      ('inq-handoff', '${TENANT_SAMPLE_KOBO}', '${ORG_PRODUCTION}', 'phone', 'handoff', '2026-12-29T06:00:00.000Z', 'line-1');
    INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES
      ('msg-long', 'inq-long', 'visitor', '${LONG_WORD}について教えてください', '2026-12-29T01:00:00.000Z'),
      ('msg-percent', 'inq-percent', 'visitor', '料金は100%割引になりますか', '2026-12-29T02:00:00.000Z'),
      ('msg-percent-other', 'inq-underscore', 'visitor', '料金は100円ですか', '2026-12-29T03:00:00.000Z'),
      ('msg-underscore', 'inq-underscore', 'visitor', 'order_id を教えてください', '2026-12-29T03:00:00.000Z'),
      ('msg-backslash', 'inq-backslash', 'visitor', 'path C:\\temp です', '2026-12-29T04:00:00.000Z'),
      ('msg-case', 'inq-case', 'visitor', 'Contact via GitHub', '2026-12-29T05:00:00.000Z'),
      ('msg-handoff', 'inq-handoff', 'visitor', 'handoff question', '2026-12-29T06:00:00.000Z');
    INSERT INTO inquiry_handoffs (id, inquiry_id, reason, contact_email, contact_phone, status) VALUES
      ('handoff-1', 'inq-handoff', '見積もりの相談', NULL, NULL, 'waiting');
  `);
  return d1InquiryRepository(nodeSqliteClient(db));
};

const listIds = async (repository: ReturnType<typeof d1InquiryRepository>, query: string | null) =>
  (
    await repository.list({
      tenantId: TENANT_SAMPLE_KOBO,
      organizationIds: null,
      channel: null,
      assignee: null,
      query,
    })
  ).map((row) => row.id);

describe('D1InquiryRepository.list query', () => {
  it.each([
    { label: 'a 40-character Japanese word in a message', query: LONG_WORD, expected: ['inq-long'] },
    { label: 'a percent sign is matched literally', query: '100%', expected: ['inq-percent'] },
    { label: 'an underscore is matched literally', query: 'order_id', expected: ['inq-underscore'] },
    { label: 'a backslash is matched literally', query: 'C:\\temp', expected: ['inq-backslash'] },
    { label: 'ASCII matching ignores case', query: 'github', expected: ['inq-case'] },
    { label: 'the reason of a handoff is searched', query: '見積もり', expected: ['inq-handoff'] },
    { label: 'a word that matches nothing returns no rows', query: 'no-such-word', expected: [] },
    { label: 'no query returns every inquiry', query: null, expected: null },
  ])('finds rows for $label', async ({ query, expected }) => {
    const repository = await createRepository();
    const ids = await listIds(repository, query);
    if (expected === null) {
      expect(ids.sort()).toEqual([
        'inq-backslash',
        'inq-case',
        'inq-handoff',
        'inq-long',
        'inq-percent',
        'inq-underscore',
      ]);
      return;
    }
    expect(ids).toEqual(expected);
  });
});
