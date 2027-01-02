import type { SQLInputValue } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { TWILIO_VOICE_PATH } from './adapter/endpoint/phone/phoneRoutes';
import {
  createFixtureDatabase,
  FIXTURE_PASSWORD,
  SIGN_IN_EMAIL,
  TENANT_SAMPLE_KOBO,
} from './adapter/endpoint/rest/testing/AppFixture';
import { createInMemoryRecordingFileStore } from './adapter/endpoint/rest/testing/InMemoryRecordingFileStore';
import { computeTwilioSignature } from './adapter/telephony/twilio/TwilioRequestSignature';
import worker from './worker';

const createD1Database = (database: import('node:sqlite').DatabaseSync): D1Database =>
  ({
    prepare(sql: string) {
      return {
        bind(...parameters: SQLInputValue[]) {
          return {
            async all<T>() {
              return { results: database.prepare(sql).all(...parameters) as T[] };
            },
            async first<T>() {
              return (database.prepare(sql).get(...parameters) as T | undefined) ?? null;
            },
            async run() {
              database.prepare(sql).run(...parameters);
              return { success: true, meta: {} };
            },
          };
        },
      };
    },
  }) as unknown as D1Database;

const createEnvironment = async (
  options: {
    inquiryServiceState?: string;
    phoneReceptionState?: string;
    publicBaseUrl?: string;
    email?: { send: () => Promise<void> };
    mailFrom?: string;
  } = {},
) => {
  const { db } = await createFixtureDatabase();
  const assets = { fetch: vi.fn(async () => new Response('asset', { headers: { ETag: 'asset-tag' } })) };
  const env = {
    DB: createD1Database(db),
    ASSETS: assets,
    RECORDINGS: createInMemoryRecordingFileStore(),
    INQUIRY_CALL_SESSION: { idFromName: vi.fn(), get: vi.fn() },
    TWILIO_AUTH_TOKEN: 'local-test-token',
    ...(options.inquiryServiceState === undefined ? {} : { INQUIRY_SERVICE_STATE: options.inquiryServiceState }),
    ...(options.phoneReceptionState === undefined ? {} : { PHONE_RECEPTION_STATE: options.phoneReceptionState }),
    ...(options.publicBaseUrl === undefined ? {} : { PUBLIC_BASE_URL: options.publicBaseUrl }),
    ...(options.email === undefined ? {} : { EMAIL: options.email }),
    ...(options.mailFrom === undefined ? {} : { MAIL_FROM: options.mailFrom }),
  } as unknown as import('./worker').Env;
  return {
    db,
    env,
    assets,
  } as const;
};

const signInThroughWorker = async (env: Parameters<typeof worker.fetch>[1]) => {
  const response = await worker.fetch(
    new Request('https://reply.example.test/api/v1/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: SIGN_IN_EMAIL.owner, password: FIXTURE_PASSWORD }),
    }),
    env,
  );
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  expect(response.status).toBe(200);
  expect(cookie).toBeDefined();
  return cookie as string;
};

describe('worker inquiry service release states', () => {
  it.each([
    {
      name: 'reports the phone reception as released only for the released flag value',
      flag: 'released',
      expected: 'released',
    },
    { name: 'keeps the phone reception unreleased for any other flag value', flag: 'enabled', expected: 'unreleased' },
    { name: 'keeps the phone reception unreleased when the flag is absent', flag: undefined, expected: 'unreleased' },
  ] as const)('$name', async ({ flag, expected }) => {
    const { env } = await createEnvironment({
      inquiryServiceState: 'released',
      phoneReceptionState: flag,
      publicBaseUrl: 'https://reply.example.test',
      email: { send: async () => undefined },
      mailFrom: 'noreply@reply.example.test',
    });
    const release = await worker.fetch(new Request('https://reply.example.test/api/v1/service-release'), env);
    await expect(release.json()).resolves.toMatchObject({ phoneReceptionState: expected });
  });

  it('serves the released feature, widget, and phone paths when enabled', async () => {
    const { env } = await createEnvironment({
      inquiryServiceState: 'released',
      publicBaseUrl: 'https://reply.example.test',
      email: { send: async () => undefined },
      mailFrom: 'noreply@reply.example.test',
    });
    const cookie = await signInThroughWorker(env);

    const release = await worker.fetch(new Request('https://reply.example.test/api/v1/service-release'), env);
    expect(release.status).toBe(200);
    await expect(release.json()).resolves.toEqual({
      inquiryServiceState: 'released',
      phoneReceptionState: 'unreleased',
    });

    const inquiries = await worker.fetch(
      new Request(`https://reply.example.test/api/v1/tenants/${TENANT_SAMPLE_KOBO}/inquiries`, {
        headers: { cookie },
      }),
      env,
    );
    expect(inquiries.status).toBe(200);

    const widget = await worker.fetch(new Request('https://reply.example.test/w/sample-kobo-web'), env);
    expect(widget.status).toBe(200);
    expect(widget.headers.get('Content-Security-Policy')).toContain('frame-ancestors');
    expect(widget.headers.get('Cache-Control')).toBe('no-store');

    const phoneUrl = `https://reply.example.test${TWILIO_VOICE_PATH}`;
    const phoneParameters = new URLSearchParams({ CallSid: 'CA123', To: '+15550100001', From: '+15550100002' });
    const signature = await computeTwilioSignature({
      url: phoneUrl,
      params: Object.fromEntries(phoneParameters),
      authToken: 'local-test-token',
    });
    const phone = await worker.fetch(
      new Request(phoneUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'X-Twilio-Signature': signature },
        body: phoneParameters,
      }),
      env,
    );
    expect(phone.status).toBe(200);
    await expect(phone.text()).resolves.toContain('<Response>');
  });

  it.each([
    { label: 'explicitly unreleased', value: 'unreleased' },
    { label: 'absent', value: undefined },
  ])('keeps the main behavior for $label', async ({ value }) => {
    const { env, assets } = await createEnvironment({ inquiryServiceState: value });
    const cookie = await signInThroughWorker(env);
    const session = await worker.fetch(
      new Request('https://reply.example.test/api/v1/session', { headers: { cookie } }),
      env,
    );
    expect(session.status).toBe(200);

    const implementedFalse = await worker.fetch(
      new Request('https://reply.example.test/api/v1/visitor/widgets/sample-kobo-web'),
      env,
    );
    expect(implementedFalse.status).toBe(501);
    await expect(implementedFalse.json()).resolves.toMatchObject({ error: { code: 'not_implemented' } });

    const outsideContract = await worker.fetch(new Request('https://reply.example.test/api/v1/auth/config'), env);
    expect(outsideContract.status).toBe(404);
    await expect(outsideContract.json()).resolves.toMatchObject({ error: { code: 'not_found' } });

    const asset = await worker.fetch(new Request('https://reply.example.test/w/sample-kobo-web'), env);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('Content-Security-Policy')).toBeNull();
    expect(asset.headers.get('Cache-Control')).toBeNull();
    expect(assets.fetch).toHaveBeenCalledWith(expect.any(Request));

    await expect(
      worker.fetch(new Request(`https://reply.example.test${TWILIO_VOICE_PATH}`, { method: 'POST' }), env),
    ).resolves.toMatchObject({ status: 404 });
    await expect(
      worker.scheduled({ cron: '* * * * *' } as ScheduledController, env, {} as ExecutionContext),
    ).resolves.toBeUndefined();
  });

  it('does not require public mail settings for unreleased API requests', async () => {
    const { env } = await createEnvironment({ inquiryServiceState: 'unreleased' });
    await expect(worker.fetch(new Request('https://reply.example.test/api/v1/session'), env)).resolves.toBeInstanceOf(
      Response,
    );
  });
});
