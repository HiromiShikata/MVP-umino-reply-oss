import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { PhoneNumberVacancyNotifier } from '../../../domain/usecase/adapter-interface/PhoneNumberVacancyNotifier';
import { phoneNumberAssign } from '../../../domain/usecase/phone-number-pool/PhoneNumberAssign';
import { phoneNumberPoolRegister } from '../../../domain/usecase/phone-number-pool/PhoneNumberPoolRegister';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1PhoneNumberPoolRepository } from '../../repository/d1/D1PhoneNumberPoolRepository';
import type { SqlValue } from '../../repository/SqlClient';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { computeTwilioSignature } from '../../telephony/twilio/TwilioRequestSignature';
import { createFixtureDatabase, TENANT_SAMPLE_KOBO, USER_OWNER, USER_SUPER_ADMIN } from '../rest/testing/AppFixture';
import type { PhoneEnv } from './PhoneEnv';
import { handlePhoneRoute, TWILIO_VOICE_PATH } from './phoneRoutes';

const START = '2027-01-01T00:00:00.000Z';
const ASSIGNED_NUMBER = '+815000000123';

const d1Over = (db: DatabaseSync): D1Database => {
  const sql = nodeSqliteClient(db);
  return {
    prepare: (statement: string) => ({
      bind: (...params: SqlValue[]) => ({
        all: async () => ({ results: await sql.all(statement, params) }),
        first: () => sql.first(statement, params),
        run: () => sql.run(statement, params),
      }),
    }),
  } as unknown as D1Database;
};

const noticeNothing: PhoneNumberVacancyNotifier = { notifyNoVacancy: async () => {}, notifyLowVacancy: async () => {} };

describe('criterion 4: a signed inbound call to an assigned number is answered for that company', () => {
  it('creates a call for the assigned company and answers with the AI media stream', async () => {
    const { db } = await createFixtureDatabase();
    const sql = nodeSqliteClient(db);
    const runtime = webCryptoRuntime(() => new Date(START));
    const repo = d1PhoneNumberPoolRepository(sql);
    const register = phoneNumberPoolRegister({
      phoneNumberPoolRepository: repo,
      auditLogRepository: d1AuditLogRepository(sql),
      runtime,
    });
    const registered = await register(
      { userId: USER_SUPER_ADMIN, tenantId: TENANT_SAMPLE_KOBO, roleKind: 'superAdmin', permissions: [] },
      { phoneNumber: ASSIGNED_NUMBER, providerNumberId: 'PN-1', assignableFrom: START },
    );
    expect(registered.ok).toBe(true);
    const assigned = await phoneNumberAssign({
      phoneNumberPoolRepository: repo,
      auditLogRepository: d1AuditLogRepository(sql),
      runtime,
      vacancyNotifier: noticeNothing,
    })({
      tenantId: TENANT_SAMPLE_KOBO,
      consent: { consentUserId: USER_OWNER, consentedAt: START, consentTextVersion: 'v1' },
    });
    expect(assigned).toMatchObject({
      ok: true,
      value: { status: 'assigned', assignment: { phoneNumber: ASSIGNED_NUMBER } },
    });

    const env = {
      DB: d1Over(db),
      TWILIO_AUTH_TOKEN: 'local-test-token',
      PUBLIC_BASE_URL: 'https://reply.example.test',
    } as unknown as PhoneEnv;
    const url = `${env.PUBLIC_BASE_URL}${TWILIO_VOICE_PATH}`;
    const params = { CallSid: 'CA-assigned', To: ASSIGNED_NUMBER, From: '+815099999999' };
    const signature = await computeTwilioSignature({ url, params, authToken: env.TWILIO_AUTH_TOKEN });
    const response = await handlePhoneRoute(
      new Request(url, {
        method: 'POST',
        headers: { 'X-Twilio-Signature': signature },
        body: new URLSearchParams(params),
      }),
      env,
    );
    expect(response?.status).toBe(200);
    expect(await response?.text()).toContain('<Stream url="wss://reply.example.test/');
    const calls = await sql.all<{ tenant_id: string }>("SELECT tenant_id FROM inquiries WHERE channel = 'phone'");
    expect(calls.map((row) => row.tenant_id)).toEqual([TENANT_SAMPLE_KOBO]);
  });
});
