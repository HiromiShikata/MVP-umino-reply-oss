import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { SqlValue } from '../../repository/SqlClient';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { computeTwilioSignature } from '../../telephony/twilio/TwilioRequestSignature';
import { createFixtureDatabase, ORG_PRODUCTION, ORG_SALES, TENANT_SAMPLE_KOBO } from '../rest/testing/AppFixture';
import type { PhoneEnv } from './PhoneEnv';
import { handlePhoneRoute, TWILIO_VOICE_PATH } from './phoneRoutes';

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

const receiveCall = async (db: DatabaseSync): Promise<number> => {
  const env = {
    DB: d1Over(db),
    TWILIO_AUTH_TOKEN: 'local-test-token',
    PUBLIC_BASE_URL: 'https://reply.example.test',
  } as unknown as PhoneEnv;
  const url = `${env.PUBLIC_BASE_URL}${TWILIO_VOICE_PATH}`;
  const params = { CallSid: 'CA1', To: '+15550100001', From: '+15550100002' };
  const signature = await computeTwilioSignature({ url, params, authToken: env.TWILIO_AUTH_TOKEN });
  const response = await handlePhoneRoute(
    new Request(url, {
      method: 'POST',
      headers: { 'X-Twilio-Signature': signature },
      body: new URLSearchParams(params),
    }),
    env,
  );
  return response?.status ?? 0;
};

describe('a received phone call', () => {
  it('stores the organization of the line at the time of the call and keeps it after the line changes', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, organization_id, business_hours_json, out_of_hours_guidance)
        VALUES ('line-1', '${TENANT_SAMPLE_KOBO}', '+15550100001', '${ORG_PRODUCTION}', '{"start":"09:00","end":"22:00"}', '');
    `);
    expect(await receiveCall(db)).toBe(200);
    db.exec(`UPDATE phone_lines SET organization_id = '${ORG_SALES}' WHERE id = 'line-1';`);
    expect(await receiveCall(db)).toBe(200);
    const stored = await nodeSqliteClient(db).all<{ organization_id: string }>(
      "SELECT organization_id FROM inquiries WHERE channel = 'phone' ORDER BY rowid",
    );
    expect(stored.map((row) => row.organization_id)).toEqual([ORG_PRODUCTION, ORG_SALES]);
  });
});
