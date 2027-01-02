import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO, USER_OWNER } from './testing/AppFixture';

describe('audit log handlers', () => {
  it('returns the target name for every supported target type, including deleted organizations, roles and inquiries', async () => {
    const { app, db } = await createFixtureApp();
    const createdAt = '2026-12-28T00:00:00.000Z';
    db.exec(`
      INSERT INTO organizations (id, tenant_id, parent_organization_id, name) VALUES ('audit-org', '${TENANT_SAMPLE_KOBO}', NULL, '監査組織');
      INSERT INTO roles (id, tenant_id, kind, name) VALUES ('audit-role', '${TENANT_SAMPLE_KOBO}', 'custom', '監査役割');
      INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES ('audit-doc', '${TENANT_SAMPLE_KOBO}', NULL, '監査文書', '本文', NULL, 'draft', '${createdAt}');
      INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting) VALUES ('${TENANT_SAMPLE_KOBO}', '監査ボット', '株式会社星砂ラボ', NULL, 'こんにちは');
      INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES ('audit-widget', '${TENANT_SAMPLE_KOBO}', 'audit-site', '[]', 'paused');
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES ('audit-phone', '${TENANT_SAMPLE_KOBO}', '+15550999999', '{}', '案内');
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at) VALUES ('audit-inquiry', '${TENANT_SAMPLE_KOBO}', NULL, 'phone', NULL, 'audit-phone', 'open', '${createdAt}');
      INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent) VALUES ('audit-call', 'audit-inquiry', '${createdAt}', '${createdAt}', 0, 0);
      INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES ('audit-message', 'audit-inquiry', 'visitor', '質問', '${createdAt}');
      INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at) VALUES ('audit-phone-inquiry', '${TENANT_SAMPLE_KOBO}', NULL, 'phone', NULL, 'audit-phone', 'open', '${createdAt}'), ('audit-web-inquiry', '${TENANT_SAMPLE_KOBO}', NULL, 'web', 'audit-widget', NULL, 'open', '${createdAt}');
      INSERT INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent) VALUES ('audit-phone-call', 'audit-phone-inquiry', '${createdAt}', '${createdAt}', 0, 0);
      INSERT INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES ('audit-web-message', 'audit-web-inquiry', 'visitor', '質問', '${createdAt}');
      INSERT INTO directory_imports (id, tenant_id, kind, status, row_count, error_count, created_by_user_id, created_at) VALUES ('audit-users-import', '${TENANT_SAMPLE_KOBO}', 'users', 'applied', 1, 0, '${USER_OWNER}', '${createdAt}'), ('audit-orgs-import', '${TENANT_SAMPLE_KOBO}', 'organizations', 'applied', 1, 0, '${USER_OWNER}', '${createdAt}');
    `);
    const rows = [
      { id: 'audit-target-0', targetType: 'user', targetId: USER_OWNER, expectedName: 'オーナー' },
      { id: 'audit-target-1', targetType: 'organization', targetId: 'audit-org', expectedName: '監査組織' },
      { id: 'audit-target-2', targetType: 'role', targetId: 'audit-role', expectedName: '監査役割' },
      {
        id: 'audit-target-3',
        targetType: 'tenant',
        targetId: TENANT_SAMPLE_KOBO,
        expectedName: '株式会社星砂ラボ',
      },
      { id: 'audit-target-4', targetType: 'knowledge_document', targetId: 'audit-doc', expectedName: '監査文書' },
      { id: 'audit-target-5', targetType: 'bot_profile', targetId: TENANT_SAMPLE_KOBO, expectedName: '監査ボット' },
      { id: 'audit-target-6', targetType: 'phone_line', targetId: 'audit-phone', expectedName: '+15550999999' },
      { id: 'audit-target-7', targetType: 'web_widget', targetId: 'audit-widget', expectedName: 'audit-site' },
      {
        id: 'audit-target-8',
        targetType: 'directory_import',
        targetId: 'audit-users-import',
        expectedName: '利用者の一括登録',
      },
      {
        id: 'audit-target-9',
        targetType: 'directoryImport',
        targetId: 'audit-orgs-import',
        expectedName: '組織の一括登録',
      },
      {
        id: 'audit-target-10',
        targetType: 'inquiry',
        targetId: 'audit-inquiry',
        expectedName: '削除済みのお問い合わせ',
      },
      {
        id: 'audit-target-11',
        targetType: 'inquiry_call',
        targetId: 'audit-call',
        expectedName: '削除済みのお問い合わせ',
      },
      {
        id: 'audit-target-12',
        targetType: 'inquiry_message',
        targetId: 'audit-message',
        expectedName: '削除済みのお問い合わせ',
      },
      {
        id: 'audit-target-13',
        targetType: 'inquiry_call',
        targetId: 'audit-phone-call',
        expectedName: '電話のお問い合わせ 2026/12/28 09:00',
      },
      {
        id: 'audit-target-14',
        targetType: 'inquiry_message',
        targetId: 'audit-web-message',
        expectedName: 'Webのお問い合わせ 2026/12/28 09:00',
      },
      { id: 'audit-target-15', targetType: 'session', targetId: null, expectedName: null },
    ] as const;
    for (const row of rows) {
      db.prepare(
        'INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        row.id,
        TENANT_SAMPLE_KOBO,
        USER_OWNER,
        `audit.${row.id}`,
        row.targetType,
        row.targetId,
        'success',
        createdAt,
      );
    }
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect(
      (
        await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/organizations/audit-org`, {
          method: 'DELETE',
          headers: { cookie },
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/roles/audit-role`, {
          method: 'DELETE',
          headers: { cookie },
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries/audit-inquiry`, {
          method: 'DELETE',
          headers: { cookie },
        })
      ).status,
    ).toBe(204);

    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?limit=100`, {
      headers: { cookie },
    });
    const body = (await response.json()) as { auditLogs: Array<{ id: string; targetName: string | null }> };

    expect(response.status).toBe(200);
    for (const row of rows) expect(body.auditLogs.find((log) => log.id === row.id)?.targetName).toBe(row.expectedName);
  });

  it('returns names for caller companies and industries after deletion', async () => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: 'released' });
    const createdAt = '2026-12-28T00:00:00.000Z';
    db.exec(`
      INSERT INTO industries (id, tenant_id, name) VALUES ('audit-industry', '${TENANT_SAMPLE_KOBO}', '架空小売');
      INSERT INTO caller_companies (id, tenant_id, name, industry_id, updated_at) VALUES ('audit-company', '${TENANT_SAMPLE_KOBO}', '架空会社', 'audit-industry', '${createdAt}');
      INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES
        ('audit-industry-log', '${TENANT_SAMPLE_KOBO}', '${USER_OWNER}', 'industry.delete', 'industry', 'audit-industry', 'success', '${createdAt}'),
        ('audit-company-log', '${TENANT_SAMPLE_KOBO}', '${USER_OWNER}', 'callerCompany.delete', 'caller_company', 'audit-company', 'success', '${createdAt}');
    `);
    db.exec(
      "DELETE FROM caller_companies WHERE id = 'audit-company'; DELETE FROM industries WHERE id = 'audit-industry';",
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?limit=100`, {
      headers: { cookie },
    });
    const body = (await response.json()) as {
      auditLogs: Array<{ id: string; targetType: string; targetName: string | null }>;
    };
    expect(response.status).toBe(200);
    expect(body.auditLogs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'audit-industry-log', targetType: 'industry', targetName: '架空小売' }),
        expect.objectContaining({ id: 'audit-company-log', targetType: 'caller_company', targetName: '架空会社' }),
      ]),
    );
  });

  it('uses inclusive Japan calendar-day bounds for audit logs', async () => {
    const { app, db } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    db.exec(`
      INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES
        ('log-to-included', '${TENANT_SAMPLE_KOBO}', '${USER_OWNER}', 'boundary.to.included', 'test', NULL, 'success', '2026-12-28T14:59:59.999Z'),
        ('log-to-excluded', '${TENANT_SAMPLE_KOBO}', '${USER_OWNER}', 'boundary.to.excluded', 'test', NULL, 'success', '2026-12-28T15:00:00.000Z'),
        ('log-from-included', '${TENANT_SAMPLE_KOBO}', '${USER_OWNER}', 'boundary.from.included', 'test', NULL, 'success', '2026-12-27T15:00:00.000Z'),
        ('log-from-excluded', '${TENANT_SAMPLE_KOBO}', '${USER_OWNER}', 'boundary.from.excluded', 'test', NULL, 'success', '2026-12-27T14:59:59.999Z')
    `);

    const toResponse = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?to=2026-12-28`, {
      headers: { cookie },
    });
    const toBody = (await toResponse.json()) as { auditLogs: Array<{ id: string }> };
    expect(toBody.auditLogs.map((log) => log.id)).toEqual(expect.arrayContaining(['log-to-included']));
    expect(toBody.auditLogs.map((log) => log.id)).not.toEqual(expect.arrayContaining(['log-to-excluded']));

    const fromResponse = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?from=2026-12-28`, {
      headers: { cookie },
    });
    const fromBody = (await fromResponse.json()) as { auditLogs: Array<{ id: string }> };
    expect(fromBody.auditLogs.map((log) => log.id)).toEqual(expect.arrayContaining(['log-from-included']));
    expect(fromBody.auditLogs.map((log) => log.id)).not.toEqual(expect.arrayContaining(['log-from-excluded']));
  });

  it('combines inclusive date, actor, action, limit and offset filters', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(
      `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?from=2026-12-01&to=2026-12-28&actorUserId=user-owner&action=role.create&limit=1&offset=0`,
      { headers: { cookie } },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ auditLogs: expect.any(Array), limit: 1, offset: 0 });
  });

  it('shows the display name of the person who acted next to the user id', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?actorUserId=${USER_OWNER}`, {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { auditLogs: Array<{ actorUserId: string; actorName: string | null }> };
    expect(body.auditLogs.length).toBeGreaterThan(0);
    for (const log of body.auditLogs) {
      expect(log).toMatchObject({ actorUserId: USER_OWNER, actorName: 'オーナー' });
    }
  });

  it.each(['from=not-a-date', 'limit=0', 'limit=101'])('returns invalid_input for %s', async (query) => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?${query}`, {
      headers: { cookie },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_input' } });
  });

  it('has no audit-log write endpoint', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect(
      (
        await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs`, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'forged' }),
        })
      ).status,
    ).toBe(404);
  });

  it('includes the sign-in entry under its day in Japan', async () => {
    const { app } = await createFixtureApp({ nowIso: '2026-12-27T15:30:00.000Z' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const today = '2026-12-28';
    const response = await app.request(`/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?from=${today}&to=${today}`, {
      headers: { cookie },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { auditLogs: Array<{ action: string }> };
    expect(body.auditLogs).toEqual(expect.arrayContaining([expect.objectContaining({ action: 'session.create' })]));
  });
});
