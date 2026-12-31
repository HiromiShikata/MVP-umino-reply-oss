import { describe, expect, it } from 'vitest';
import {
  createFixtureApp,
  ORG_DEVELOPMENT,
  ORG_PRODUCTION,
  SIGN_IN_EMAIL,
  signIn,
  TENANT_SAMPLE_KOBO,
  USER_OWNER,
  USER_STAFF,
} from './testing/AppFixture';

type Fixture = Awaited<ReturnType<typeof createFixtureApp>>;
type App = Fixture['app'];
type Database = Fixture['db'];
type ListResponse = {
  total: number;
  inquiries: { id: string; status: string; assignee: { userId: string } | null }[];
  statusCounts: Record<string, number>;
};
type CandidatesResponse = { candidates: { userId: string; displayName: string }[] };

const request = (app: App, path: string, method = 'GET', cookie?: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json' },
    ...(body === undefined || method === 'GET' ? {} : { body: JSON.stringify(body) }),
  });

const candidatesPath = (inquiryId: string) =>
  `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/${inquiryId}/assignee-candidates`;

const addInquiry = (
  db: Database,
  input: {
    id: string;
    organizationId: string | null;
    status: string;
    createdAt: string;
    channel?: 'web' | 'phone';
    assigneeUserId?: string | null;
  },
) => {
  const channel = input.channel ?? 'web';
  const endpointId = `${input.id}-endpoint`;
  if (channel === 'web')
    db.prepare(
      "INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES (?, ?, ?, ?, 'accepting')",
    ).run(endpointId, TENANT_SAMPLE_KOBO, `${input.id}.test`, '[]');
  else
    db.prepare(
      'INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES (?, ?, ?, ?, ?)',
    ).run(endpointId, TENANT_SAMPLE_KOBO, `090${input.id}`, '{}', 'guidance');
  db.prepare(
    'INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, assignee_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    input.id,
    TENANT_SAMPLE_KOBO,
    input.organizationId,
    channel,
    channel === 'web' ? endpointId : null,
    channel === 'phone' ? endpointId : null,
    input.status,
    input.assigneeUserId ?? null,
    input.createdAt,
  );
  db.prepare(
    "INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES (?, ?, 'visitor', ?, ?)",
  ).run(`${input.id}-message`, input.id, `${input.id} question 50% _value`, input.createdAt);
};

describe('inquiry handler characterization', () => {
  it('derives every handoff and inquiry status and reports unfiltered counts', async () => {
    const { app, db } = await createFixtureApp();
    const cases: readonly (readonly [string | null, string, string])[] = [
      ['waiting', 'open', 'todo'],
      ['accepted', 'open', 'handoff'],
      ['done', 'open', 'done'],
      [null, 'answered', 'answered'],
      [null, 'closed', 'done'],
      [null, 'handoff', 'todo'],
      [null, 'open', 'todo'],
    ] as const;
    for (const [caseIndex, [handoffStatus, inquiryStatus, expectedStatus]] of cases.entries()) {
      const id = `status-${inquiryStatus}-${handoffStatus ?? 'none'}`;
      addInquiry(db, {
        id,
        organizationId: ORG_PRODUCTION,
        status: inquiryStatus,
        createdAt: `2026-12-28T00:00:${String(caseIndex).padStart(2, '0')}.000Z`,
      });
      if (handoffStatus)
        db.prepare('INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES (?, ?, ?, ?)').run(
          `${id}-handoff`,
          id,
          `${id} reason`,
          handoffStatus,
        );
      expect(expectedStatus).toBeDefined();
    }
    const response = await request(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries`,
      'GET',
      await signIn(app, SIGN_IN_EMAIL.owner),
    );
    const body = (await response.json()) as ListResponse;
    expect(response.status).toBe(200);
    expect(body.total).toBe(7);
    expect(body.statusCounts).toEqual({ todo: 3, handoff: 1, done: 2, answered: 1 });
    expect(body.inquiries.map((inquiry) => inquiry.status).sort()).toEqual(
      ['todo', 'handoff', 'done', 'answered', 'done', 'todo', 'todo'].sort(),
    );
  });

  it('filters channel, assignee, escaped query text, status, and paginates ordered results', async () => {
    const { app, db } = await createFixtureApp();
    addInquiry(db, {
      id: 'filter-old',
      organizationId: ORG_PRODUCTION,
      status: 'open',
      createdAt: '2026-12-28T00:00:01.000Z',
    });
    addInquiry(db, {
      id: 'filter-phone',
      organizationId: ORG_PRODUCTION,
      status: 'answered',
      channel: 'phone',
      assigneeUserId: USER_STAFF,
      createdAt: '2026-12-28T00:00:02.000Z',
    });
    addInquiry(db, {
      id: 'filter-new',
      organizationId: ORG_PRODUCTION,
      status: 'open',
      createdAt: '2026-12-28T00:00:03.000Z',
    });
    db.prepare('UPDATE inquiry_messages SET body = ? WHERE inquiry_id IN (?, ?)').run(
      'ordinary question',
      'filter-old',
      'filter-phone',
    );
    db.prepare('UPDATE inquiry_messages SET body = ? WHERE inquiry_id = ?').run(
      'literal % and _ markers',
      'filter-new',
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const list = async (query: string) =>
      (await (
        await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries?${query}`, 'GET', cookie)
      ).json()) as ListResponse;
    expect((await list('channel=phone')).inquiries.map((inquiry) => inquiry.id)).toEqual(['filter-phone']);
    expect((await list(`assignee=${USER_STAFF}`)).inquiries.map((inquiry) => inquiry.id)).toEqual(['filter-phone']);
    expect((await list('assignee=none')).inquiries.map((inquiry) => inquiry.id)).toEqual(['filter-new', 'filter-old']);
    expect((await list('q=%25')).inquiries.map((inquiry) => inquiry.id)).toEqual(['filter-new']);
    expect((await list('q=%5F')).inquiries.map((inquiry) => inquiry.id)).toEqual(['filter-new']);
    const paged = await list('status=todo&limit=1&offset=1');
    expect(paged.total).toBe(2);
    expect(paged.inquiries.map((inquiry) => inquiry.id)).toEqual(['filter-old']);
    expect(
      (await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries?status=open`, 'GET', cookie)).status,
    ).toBe(400);
  });

  it('applies parent visibility, no-view visibility, and null-organization behavior', async () => {
    const { app, db } = await createFixtureApp();
    addInquiry(db, {
      id: 'child',
      organizationId: ORG_DEVELOPMENT,
      status: 'open',
      createdAt: '2026-12-28T00:00:01.000Z',
    });
    addInquiry(db, { id: 'no-org', organizationId: null, status: 'open', createdAt: '2026-12-28T00:00:02.000Z' });
    const staff = await signIn(app, SIGN_IN_EMAIL.staff);
    const list = (await (
      await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries`, 'GET', staff)
    ).json()) as ListResponse;
    expect(list.inquiries.map((inquiry) => inquiry.id)).toEqual(['child']);
    db.prepare('DELETE FROM user_viewable_organizations WHERE user_id = ?').run(USER_STAFF);
    const noView = (await (
      await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries`, 'GET', staff)
    ).json()) as ListResponse;
    expect(noView.inquiries).toEqual([]);
    expect((await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/no-org`, 'GET', staff)).status).toBe(
      404,
    );
  });

  it('lists the owner for an inquiry without an organization and accepts that assignment', async () => {
    const { app, db } = await createFixtureApp();
    addInquiry(db, {
      id: 'no-org-assignment',
      organizationId: null,
      status: 'open',
      createdAt: '2026-12-28T00:00:01.000Z',
    });
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const candidatesResponse = await request(app, candidatesPath('no-org-assignment'), 'GET', owner);
    const candidates = (await candidatesResponse.json()) as CandidatesResponse;

    expect(candidatesResponse.status).toBe(200);
    expect(candidates.candidates.map((candidate) => candidate.userId)).toContain(USER_OWNER);

    const assignment = await request(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/no-org-assignment/assignee`,
      'PUT',
      owner,
      { assigneeUserId: USER_OWNER },
    );
    expect(assignment.status).toBe(204);
  });

  it('orders candidates by binary display name and then user id', async () => {
    const { app, db } = await createFixtureApp();
    addInquiry(db, {
      id: 'binary-order',
      organizationId: ORG_PRODUCTION,
      status: 'open',
      createdAt: '2026-12-28T00:00:01.000Z',
    });
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run('b-user', USER_OWNER);
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run('B-user', USER_STAFF);
    const owner = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await request(app, candidatesPath('binary-order'), 'GET', owner);
    const candidates = (await response.json()) as CandidatesResponse;

    expect(response.status).toBe(200);
    expect(candidates.candidates.slice(0, 2).map((candidate) => candidate.userId)).toEqual([USER_STAFF, USER_OWNER]);
  });

  it('returns conflict for a missing handoff and records write side effects', async () => {
    const { app, db } = await createFixtureApp();
    addInquiry(db, {
      id: 'conflict',
      organizationId: ORG_PRODUCTION,
      status: 'open',
      createdAt: '2026-12-28T00:00:01.000Z',
    });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const conflict = await request(
      app,
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/conflict/handoff`,
      'PUT',
      cookie,
      {
        status: 'accepted',
      },
    );
    expect(conflict.status).toBe(409);
    expect(
      (
        await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/conflict/assignee`, 'PUT', cookie, {
          assigneeUserId: null,
        })
      ).status,
    ).toBe(204);
    expect(
      db.prepare("SELECT action, target_id FROM audit_logs WHERE action = 'inquiry.assignee.update'").get(),
    ).toEqual({
      action: 'inquiry.assignee.update',
      target_id: 'conflict',
    });
    expect(
      (await request(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/missing`, 'DELETE', cookie)).status,
    ).toBe(404);
  });
});
