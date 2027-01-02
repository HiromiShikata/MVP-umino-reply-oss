import { describe, expect, it } from 'vitest';
import { createFixtureApp, SIGN_IN_EMAIL, signIn, TENANT_OTHER, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const destinationPath = `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-destinations`;

const requestJson = async (app: ReturnType<typeof import('./createApp').createApp>, path: string, cookie: string, init: RequestInit = {}) =>
  app.request(path, { ...init, headers: { cookie, 'content-type': 'application/json', ...(init.headers ?? {}) } });

describe('notification destination REST contract', () => {
  it('returns 501 for every notification operation while the phone reception flag is off', async () => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'unreleased' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const responses = await Promise.all([
      requestJson(app, destinationPath, cookie),
      requestJson(app, destinationPath, cookie, { method: 'POST', body: JSON.stringify({ kind: 'email', name: '通知', emailAddress: 'notice@example.com' }) }),
      requestJson(app, `${destinationPath}/destination-1/state`, cookie, { method: 'PUT', body: JSON.stringify({ state: 'stopped' }) }),
      requestJson(app, `${destinationPath}/destination-1/test`, cookie, { method: 'POST' }),
      requestJson(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-deliveries`, cookie),
    ]);
    expect(responses.map((response) => response.status)).toEqual([501, 501, 501, 501, 501]);
  });

  it('supports create, list, test, state update and delivery list without returning the full webhook URL', async () => {
    const webhookUrl = 'https://hooks.slack.com/services/T000/B000/fictional-secret';
    const { app } = await createFixtureApp({ phoneReceptionState: 'released', notificationWebhookKey: 'fictional-webhook-key-12345678901234567890' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await requestJson(app, destinationPath, cookie, { method: 'POST', body: JSON.stringify({ kind: 'slack', name: '営業通知', webhookUrl }) });
    expect(created.status).toBe(201);
    const createdBody = await created.json() as { destination: { id: string; webhookUrlTail: string; name: string } };
    expect(createdBody.destination.name).toBe('営業通知');
    expect(createdBody.destination.webhookUrlTail).toBe('cret');
    expect(JSON.stringify(createdBody)).not.toContain(webhookUrl);

    const listed = await requestJson(app, destinationPath, cookie);
    expect(listed.status).toBe(200);
    expect(JSON.stringify(await listed.json())).not.toContain(webhookUrl);

    const state = await requestJson(app, `${destinationPath}/${createdBody.destination.id}/state`, cookie, { method: 'PUT', body: JSON.stringify({ state: 'stopped' }) });
    expect(state.status).toBe(200);
    const test = await requestJson(app, `${destinationPath}/${createdBody.destination.id}/test`, cookie, { method: 'POST' });
    expect(test.status).toBe(200);
    const deliveries = await requestJson(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/notification-deliveries?limit=20&offset=0`, cookie);
    expect(deliveries.status).toBe(200);
    expect(JSON.stringify(await deliveries.json())).not.toContain(webhookUrl);
  });

  it.each([
    { path: `/api/v1/tenants/${TENANT_OTHER}/notification-destinations`, expected: 404 },
    { path: '/api/v1/tenants/tenant-missing/notification-destinations', expected: 404 },
  ])('does not expose another tenant through %s', async ({ path, expected }) => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'released', notificationWebhookKey: 'fictional-webhook-key-12345678901234567890' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect((await requestJson(app, path, cookie)).status).toBe(expected);
  });

  it('denies a signed-in user without ResponseSettings and records audit actions for changes', async () => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'released', notificationWebhookKey: 'fictional-webhook-key-12345678901234567890' });
    const staffCookie = await signIn(app, SIGN_IN_EMAIL.staff);
    const denied = await requestJson(app, destinationPath, staffCookie);
    expect(denied.status).toBe(403);
    const ownerCookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const created = await requestJson(app, destinationPath, ownerCookie, { method: 'POST', body: JSON.stringify({ kind: 'email', name: '監査通知', emailAddress: 'audit@example.com' }) });
    expect(created.status).toBe(201);
    const audit = await requestJson(app, `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/audit-logs?limit=20&offset=0`, ownerCookie);
    const body = await audit.json() as { auditLogs: { action: string; targetType: string; targetName: string | null }[] };
    expect(body.auditLogs).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'notificationDestination.create', targetType: 'notification_destination', targetName: '監査通知' }),
    ]));
  });

  it.each([
    { body: { kind: 'slack', name: 'HTTP', webhookUrl: 'http://hooks.slack.com/services/x' } },
    { body: { kind: 'slack', name: 'Host', webhookUrl: 'https://evil.example/services/x' } },
    { body: { kind: 'email', name: 'Email', emailAddress: 'not-an-email' } },
  ])('rejects invalid destination input', async ({ body }) => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'released', notificationWebhookKey: 'fictional-webhook-key-12345678901234567890' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    expect((await requestJson(app, destinationPath, cookie, { method: 'POST', body: JSON.stringify(body) })).status).toBe(400);
  });

  it('requires the encryption key for webhook registration', async () => {
    const { app } = await createFixtureApp({ phoneReceptionState: 'released' });
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const response = await requestJson(app, destinationPath, cookie, { method: 'POST', body: JSON.stringify({ kind: 'slack', name: '鍵なし', webhookUrl: 'https://hooks.slack.com/services/x' }) });
    expect(response.status).toBe(409);
    expect(await response.text()).toContain('暗号鍵');
  });
});
