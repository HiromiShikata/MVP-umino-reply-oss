import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFixtureApp, ORG_OTHER_TENANT, SIGN_IN_EMAIL, signIn, TENANT_SAMPLE_KOBO } from './testing/AppFixture';

const base = `/api/v1/tenants/${TENANT_SAMPLE_KOBO}/settings`;

const jsonPut = (cookie: string, body: unknown) => ({
  method: 'PUT',
  headers: { 'content-type': 'application/json', cookie },
  body: JSON.stringify(body),
});

describe('tenant settings handlers', () => {
  it('returns the retention defaults and the AI usage and limit of the month', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await app.request(`${base}/tenant`, { headers: { cookie } });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      companyName: '株式会社星砂ラボ',
      recordingRetentionDays: 90,
      transcriptRetentionDays: 365,
      aiMonthlyUsageYen: 0,
      aiMonthlyLimitYen: 10000,
    });
  });

  it('saves the retention periods and reads them back', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const saved = await app.request(
      `${base}/tenant`,
      jsonPut(cookie, {
        companyName: '株式会社星砂ラボ',
        recordingRetentionDays: 30,
        transcriptRetentionDays: 180,
      }),
    );
    const read = await app.request(`${base}/tenant`, { headers: { cookie } });

    expect(saved.status).toBe(200);
    expect(await read.json()).toMatchObject({ recordingRetentionDays: 30, transcriptRetentionDays: 180 });
  });

  it('refuses a retention period outside the allowed range', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await app.request(
      `${base}/tenant`,
      jsonPut(cookie, { companyName: '株式会社星砂ラボ', recordingRetentionDays: 0, transcriptRetentionDays: 180 }),
    );

    expect(response.status).toBe(400);
  });

  it('refuses a user without the response settings permission', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.staff);

    const response = await app.request(`${base}/bot`, { headers: { cookie } });

    expect(response.status).toBe(403);
  });
});

describe('bot settings handlers', () => {
  it('saves the bot name, company name, color and greeting', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(
      `INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting) VALUES ('${TENANT_SAMPLE_KOBO}', 'Stellar Dune Reply', '株式会社星砂ラボ', NULL, 'ご用件をお聞かせください。');`,
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const saved = await app.request(
      `${base}/bot`,
      jsonPut(cookie, {
        botName: '星砂ラボ 案内',
        companyName: '株式会社星砂ラボ',
        iconDataUrl: null,
        accentColor: '#9C2B63',
        firstGreeting: 'こんにちは。',
      }),
    );
    const read = await app.request(`${base}/bot`, { headers: { cookie } });

    expect(saved.status).toBe(200);
    expect(await read.json()).toMatchObject({
      botName: '星砂ラボ 案内',
      accentColor: '#9C2B63',
      firstGreeting: 'こんにちは。',
    });
  });

  it('refuses a color that is not a six digit hex value', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(
      `INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting) VALUES ('${TENANT_SAMPLE_KOBO}', 'Stellar Dune Reply', '株式会社星砂ラボ', NULL, 'ご用件をお聞かせください。');`,
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await app.request(
      `${base}/bot`,
      jsonPut(cookie, {
        botName: 'Stellar Dune Reply',
        companyName: '株式会社星砂ラボ',
        iconDataUrl: null,
        accentColor: 'red',
        firstGreeting: 'a',
      }),
    );

    expect(response.status).toBe(400);
  });
});

describe('web settings handlers', () => {
  it('keeps the site code and saves the allowed sites and the accepting state', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(
      `INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES ('widget-sample-kobo', '${TENANT_SAMPLE_KOBO}', 'sample-kobo', '[]', 'accepting');`,
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const saved = await app.request(
      `${base}/web`,
      jsonPut(cookie, {
        siteCode: 'ignored',
        allowedOrigins: ['https://sample-kobo.example.com'],
        acceptingState: 'paused',
      }),
    );
    const read = await app.request(`${base}/web`, { headers: { cookie } });

    expect(saved.status).toBe(200);
    expect(await read.json()).toMatchObject({
      siteCode: 'sample-kobo',
      allowedOrigins: ['https://sample-kobo.example.com'],
      acceptingState: 'paused',
    });
  });

  it('rejects an organization from another tenant without changing web settings', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(
      `INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state, organization_id) VALUES ('widget-sample-kobo', '${TENANT_SAMPLE_KOBO}', 'sample-kobo', '[]', 'accepting', 'org-sales');`,
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await app.request(
      `${base}/web`,
      jsonPut(cookie, {
        siteCode: 'ignored',
        allowedOrigins: [],
        acceptingState: 'paused',
        organizationId: ORG_OTHER_TENANT,
      }),
    );

    expect(response.status).toBe(400);
    expect(
      db.prepare('SELECT accepting_state, organization_id FROM web_widgets WHERE id = ?').get('widget-sample-kobo'),
    ).toEqual({
      accepting_state: 'accepting',
      organization_id: 'org-sales',
    });
  });
});

describe('phone settings handlers', () => {
  it('returns every registered phone number and the reception hours from the phone simulator seed', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(readFileSync(resolve(process.cwd(), 'scripts/phone-simulator/seed-phone-test-data.sql'), 'utf8'));
    const response = await app.request(`${base}/phone`, {
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      phoneNumbers: string[];
      receptionStartTime: string;
      receptionEndTime: string;
    };
    expect(body).toMatchObject({
      phoneNumbers: ['+15550100001', '+15550100002'],
    });
    expect(body.receptionStartTime).not.toBe('');
    expect(body.receptionEndTime).not.toBe('');
    expect([
      { receptionStartTime: '00:00', receptionEndTime: '23:59' },
      { receptionStartTime: '00:00', receptionEndTime: '00:01' },
    ]).toContainEqual({ receptionStartTime: body.receptionStartTime, receptionEndTime: body.receptionEndTime });
  });

  it.each([
    { name: 'reports the unreleased feature state while the flag is off', state: 'unreleased' },
    { name: 'reports the released feature state while the flag is on', state: 'released' },
  ] as const)('$name', async ({ state }) => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: state });
    db.exec(readFileSync(resolve(process.cwd(), 'scripts/phone-simulator/seed-phone-test-data.sql'), 'utf8'));
    const response = await app.request(`${base}/phone`, {
      headers: { cookie: await signIn(app, SIGN_IN_EMAIL.owner) },
    });
    expect(await response.json()).toMatchObject({
      receptionMode: 'answer_registered',
      recordingMode: 'ask_consent',
      receptionFeatureState: state,
    });
  });

  it('saves the chosen reception mode and recording mode and returns them', async () => {
    const { app, db } = await createFixtureApp({ phoneReceptionState: 'released' });
    db.exec(readFileSync(resolve(process.cwd(), 'scripts/phone-simulator/seed-phone-test-data.sql'), 'utf8'));
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
    const current = (await (await app.request(`${base}/phone`, { headers: { cookie } })).json()) as Record<
      string,
      unknown
    >;
    const saved = await app.request(
      `${base}/phone`,
      jsonPut(cookie, {
        ...current,
        receptionMode: 'listen_only',
        recordingMode: 'announce_recording',
      }),
    );
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ receptionMode: 'listen_only', recordingMode: 'announce_recording' });
    const reread = await app.request(`${base}/phone`, { headers: { cookie } });
    expect(await reread.json()).toMatchObject({ receptionMode: 'listen_only', recordingMode: 'announce_recording' });
  });

  it('shows no phone number while the tenant has none, and saves reception hours and guidance', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(
      `INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text) VALUES ('phone-sample-kobo', '${TENANT_SAMPLE_KOBO}', NULL, '{"start":"09:00","end":"22:00"}', '', NULL, '', '', '');`,
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const before = await app.request(`${base}/phone`, { headers: { cookie } });
    const saved = await app.request(
      `${base}/phone`,
      jsonPut(cookie, {
        phoneNumbers: [],
        receptionStartTime: '09:00',
        receptionEndTime: '22:00',
        greetingText: 'お電話ありがとうございます。株式会社星砂ラボです。',
        outOfHoursGuidance: '',
        handoffDestination: '+81-50-1234-5678',
      }),
    );

    expect(await before.json()).toMatchObject({
      phoneNumbers: [],
      receptionStartTime: '09:00',
      receptionEndTime: '22:00',
    });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ handoffDestination: '+81-50-1234-5678' });
  });

  it('saves reception hours for every phone number of the tenant without changing other tenants or numbers', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(readFileSync(resolve(process.cwd(), 'scripts/phone-simulator/seed-phone-test-data.sql'), 'utf8'));
    db.prepare(
      'INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(
      'phone-line-other-tenant',
      'tenant-other',
      '+15550200001',
      '{"start":"08:00","end":"17:00"}',
      '別テナントの案内',
      null,
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const saved = await app.request(
      `${base}/phone`,
      jsonPut(cookie, {
        phoneNumbers: ['+15550100001', '+15550100002'],
        receptionStartTime: '10:00',
        receptionEndTime: '18:00',
        greetingText: '',
        outOfHoursGuidance: '受付時間外です。',
        handoffDestination: null,
      }),
    );

    expect(saved.status).toBe(200);
    expect(
      db
        .prepare('SELECT phone_number, business_hours_json FROM phone_lines WHERE tenant_id = ? ORDER BY phone_number')
        .all(TENANT_SAMPLE_KOBO),
    ).toEqual([
      { phone_number: '+15550100001', business_hours_json: '{"start":"10:00","end":"18:00"}' },
      { phone_number: '+15550100002', business_hours_json: '{"start":"10:00","end":"18:00"}' },
    ]);
    expect(
      db.prepare('SELECT phone_number, business_hours_json FROM phone_lines WHERE tenant_id = ?').all('tenant-other'),
    ).toEqual([{ phone_number: '+15550200001', business_hours_json: '{"start":"08:00","end":"17:00"}' }]);
  });

  it('rejects an organization from another tenant without changing phone settings', async () => {
    const { app, db } = await createFixtureApp();
    db.exec(
      `INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text, organization_id) VALUES ('phone-sample-kobo', '${TENANT_SAMPLE_KOBO}', '+15550100001', '{"start":"09:00","end":"22:00"}', 'old guidance', NULL, 'old greeting', 'old recording', 'old transcript', 'org-sales');`,
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await app.request(
      `${base}/phone`,
      jsonPut(cookie, {
        phoneNumbers: ['+15550100001'],
        receptionStartTime: '10:00',
        receptionEndTime: '18:00',
        greetingText: 'new greeting',
        outOfHoursGuidance: 'new guidance',
        handoffDestination: null,
        organizationId: ORG_OTHER_TENANT,
      }),
    );

    expect(response.status).toBe(400);
    expect(
      db
        .prepare('SELECT business_hours_json, greeting_text, organization_id FROM phone_lines WHERE id = ?')
        .get('phone-sample-kobo'),
    ).toEqual({
      business_hours_json: '{"start":"09:00","end":"22:00"}',
      greeting_text: 'old greeting',
      organization_id: 'org-sales',
    });
  });
});

describe('settings of a tenant with no stored rows', () => {
  it('reads the bot, web and phone defaults with 200 instead of 404', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const bot = await app.request(`${base}/bot`, { headers: { cookie } });
    const web = await app.request(`${base}/web`, { headers: { cookie } });
    const phone = await app.request(`${base}/phone`, { headers: { cookie } });

    expect(bot.status).toBe(200);
    expect(await bot.json()).toMatchObject({
      botName: '株式会社星砂ラボ',
      companyName: '株式会社星砂ラボ',
      accentColor: '#2F5E9E',
      iconDataUrl: null,
      firstGreeting: '',
    });
    expect(web.status).toBe(200);
    expect(await web.json()).toMatchObject({ acceptingState: 'paused', allowedOrigins: [], siteCode: '' });
    expect(phone.status).toBe(200);
    expect(await phone.json()).toMatchObject({
      phoneNumbers: [],
      receptionStartTime: '09:00',
      receptionEndTime: '22:00',
      outOfHoursGuidance: '',
      handoffDestination: null,
      greetingText: '',
    });
  });

  it('creates the bot, web and phone rows on the first save and reads the saved values back', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const botSaved = await app.request(
      `${base}/bot`,
      jsonPut(cookie, {
        botName: '星砂ラボ 案内',
        companyName: '株式会社星砂ラボ',
        iconDataUrl: null,
        accentColor: '#9C2B63',
        firstGreeting: 'こんにちは。',
      }),
    );
    const webSaved = await app.request(
      `${base}/web`,
      jsonPut(cookie, {
        siteCode: 'ignored',
        allowedOrigins: ['https://sample-kobo.example.com'],
        acceptingState: 'accepting',
      }),
    );
    const phoneSaved = await app.request(
      `${base}/phone`,
      jsonPut(cookie, {
        phoneNumbers: [],
        receptionStartTime: '10:00',
        receptionEndTime: '18:00',
        greetingText: 'お電話ありがとうございます。',
        outOfHoursGuidance: '',
        handoffDestination: null,
      }),
    );

    expect(botSaved.status).toBe(200);
    expect(webSaved.status).toBe(200);
    expect(phoneSaved.status).toBe(200);
    expect(await (await app.request(`${base}/bot`, { headers: { cookie } })).json()).toMatchObject({
      botName: '星砂ラボ 案内',
      accentColor: '#9C2B63',
      firstGreeting: 'こんにちは。',
    });
    expect(await (await app.request(`${base}/web`, { headers: { cookie } })).json()).toMatchObject({
      allowedOrigins: ['https://sample-kobo.example.com'],
      acceptingState: 'accepting',
    });
    expect(await (await app.request(`${base}/phone`, { headers: { cookie } })).json()).toMatchObject({
      phoneNumbers: [],
      receptionStartTime: '10:00',
      receptionEndTime: '18:00',
    });
  });
});

describe('tenant company settings', () => {
  it('saves and reads the contact email, including an empty value as null', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const saved = await app.request(
      `${base}/tenant`,
      jsonPut(cookie, {
        companyName: '株式会社星砂ラボ',
        contactEmail: 'contact@example.com',
        recordingRetentionDays: 90,
        transcriptRetentionDays: 365,
      }),
    );
    const read = await app.request(`${base}/tenant`, { headers: { cookie } });
    const emptySaved = await app.request(
      `${base}/tenant`,
      jsonPut(cookie, {
        companyName: '株式会社星砂ラボ',
        contactEmail: '',
        recordingRetentionDays: 90,
        transcriptRetentionDays: 365,
      }),
    );
    const emptyRead = await app.request(`${base}/tenant`, { headers: { cookie } });

    expect(saved.status).toBe(200);
    expect(await read.json()).toMatchObject({ contactEmail: 'contact@example.com' });
    expect(emptySaved.status).toBe(200);
    expect(await emptyRead.json()).toMatchObject({ contactEmail: null });
  });

  it('rejects an invalid contact email', async () => {
    const { app } = await createFixtureApp();
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await app.request(
      `${base}/tenant`,
      jsonPut(cookie, {
        companyName: '株式会社星砂ラボ',
        contactEmail: 'not-an-email',
        recordingRetentionDays: 90,
        transcriptRetentionDays: 365,
      }),
    );

    expect(response.status).toBe(400);
  });

  it('rejects retention periods outside their select options', async () => {
    const cases = [
      { recordingRetentionDays: 91, transcriptRetentionDays: 365 },
      { recordingRetentionDays: 30, transcriptRetentionDays: 30 },
      { recordingRetentionDays: 0, transcriptRetentionDays: 365 },
    ];

    for (const retention of cases) {
      const { app } = await createFixtureApp();
      const cookie = await signIn(app, SIGN_IN_EMAIL.owner);
      const response = await app.request(
        `${base}/tenant`,
        jsonPut(cookie, { companyName: '株式会社星砂ラボ', ...retention }),
      );

      expect(response.status).toBe(400);
    }
  });

  it("returns the current month's stored AI usage in whole yen", async () => {
    const { app, db } = await createFixtureApp({ nowIso: '2026-12-28T00:00:00.000Z' });
    const occurredAt = '2026-12-15T00:00:00.000Z';
    db.exec(
      `INSERT INTO ai_usage_records (id, tenant_id, inquiry_id, occurred_at, cost_micro_yen) VALUES ('usage-current-month', '${TENANT_SAMPLE_KOBO}', NULL, '${occurredAt}', 2500000);`,
    );
    const cookie = await signIn(app, SIGN_IN_EMAIL.owner);

    const response = await app.request(`${base}/tenant`, { headers: { cookie } });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ aiMonthlyUsageYen: 3, aiMonthlyLimitYen: 10000 });
  });
});
