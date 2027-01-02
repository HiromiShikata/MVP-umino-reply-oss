import { describe, expect, it } from 'vitest';
import type { AuthenticatedActor } from '../../../domain/policy/AuthenticatedActor';
import type { PhoneNumberVacancyNotifier } from '../../../domain/usecase/adapter-interface/PhoneNumberVacancyNotifier';
import { phoneNumberAssign } from '../../../domain/usecase/phone-number-pool/PhoneNumberAssign';
import { phoneNumberPoolList } from '../../../domain/usecase/phone-number-pool/PhoneNumberPoolList';
import { phoneNumberPoolRegister } from '../../../domain/usecase/phone-number-pool/PhoneNumberPoolRegister';
import { phoneNumberReclaim } from '../../../domain/usecase/phone-number-pool/PhoneNumberReclaim';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import { handleTwilioVoiceWebhook } from '../../endpoint/phone/twilioVoiceWebhook';
import {
  createFixtureDatabase,
  TENANT_SAMPLE_KOBO,
  USER_OWNER,
  USER_SUPER_ADMIN,
} from '../../endpoint/rest/testing/AppFixture';
import { computeTwilioSignature } from '../../telephony/twilio/TwilioRequestSignature';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1AuditLogRepository } from './D1AuditLogRepository';
import { d1PhoneLineRepository } from './D1PhoneLineRepository';
import { d1PhoneNumberPoolRepository } from './D1PhoneNumberPoolRepository';

const operator: AuthenticatedActor = {
  userId: USER_SUPER_ADMIN,
  tenantId: TENANT_SAMPLE_KOBO,
  roleKind: 'superAdmin',
  permissions: [],
};
const owner: AuthenticatedActor = {
  userId: USER_OWNER,
  tenantId: TENANT_SAMPLE_KOBO,
  roleKind: 'owner',
  permissions: [],
};
const DAY = 24 * 60 * 60 * 1000;
const START = '2027-01-01T00:00:00.000Z';
const consent = (userId = USER_OWNER, at = START) => ({
  consentUserId: userId,
  consentedAt: at,
  consentTextVersion: 'v1',
});

const setup = async () => {
  const { db } = await createFixtureDatabase();
  db.exec(
    `INSERT INTO tenants (id, name, status, created_at) VALUES ('tenant-b', 'B社', 'active', '${START}'), ('tenant-c', 'C社', 'active', '${START}')`,
  );
  const sql = nodeSqliteClient(db);
  let now = new Date(START);
  const runtime = webCryptoRuntime(() => now);
  const notices: string[] = [];
  const vacancyNotifier: PhoneNumberVacancyNotifier = {
    notifyNoVacancy: async () => void notices.push('none'),
    notifyLowVacancy: async (n) => void notices.push(`low:${n}`),
  };
  const repo = d1PhoneNumberPoolRepository(sql);
  const auditLogRepository = d1AuditLogRepository(sql);
  const assign = phoneNumberAssign({ phoneNumberPoolRepository: repo, auditLogRepository, runtime, vacancyNotifier });
  const reclaim = phoneNumberReclaim({ phoneNumberPoolRepository: repo, auditLogRepository, runtime });
  const register = phoneNumberPoolRegister({ phoneNumberPoolRepository: repo, auditLogRepository, runtime });
  const registerAuditCount = async () =>
    (await sql.first<{ n: number }>("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'phone_number_pool.register'"))
      ?.n ?? 0;
  const assignCount = async () =>
    (await sql.first<{ n: number }>("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'phone_number.assign'"))?.n ??
    0;
  return {
    db,
    sql,
    repo,
    runtime,
    notices,
    assign,
    reclaim,
    register,
    assignCount,
    registerAuditCount,
    setNow: (iso: string) => {
      now = new Date(iso);
    },
    registerNumber: (phoneNumber: string) =>
      register(operator, { phoneNumber, providerNumberId: `PN-${phoneNumber}`, assignableFrom: START }),
    lineOf: (phoneNumber: string) => d1PhoneLineRepository(sql).findByPhoneNumber(phoneNumber),
  };
};

describe('criterion 1: concurrent requests get distinct numbers', () => {
  it('two companies asking at once with two vacant numbers each get a different number', async () => {
    const t = await setup();
    await t.registerNumber('+815000000001');
    await t.registerNumber('+815000000002');
    const [a, b] = await Promise.all([
      t.assign({ tenantId: 'tenant-b', consent: consent() }),
      t.assign({ tenantId: 'tenant-c', consent: consent() }),
    ]);
    if (!a.ok || !b.ok) throw new Error('expected success');
    expect(a.value.status).toBe('assigned');
    expect(b.value.status).toBe('assigned');
    if (a.value.status !== 'assigned' || b.value.status !== 'assigned') throw new Error('unexpected');
    expect(a.value.assignment.phoneNumber).not.toBe(b.value.assignment.phoneNumber);
  });
  it('with one vacant number, one company gets it and the other gets no_vacancy', async () => {
    const t = await setup();
    await t.registerNumber('+815000000001');
    const [a, b] = await Promise.all([
      t.assign({ tenantId: 'tenant-b', consent: consent() }),
      t.assign({ tenantId: 'tenant-c', consent: consent() }),
    ]);
    if (!a.ok || !b.ok) throw new Error('expected success');
    const statuses = [a.value.status, b.value.status].sort();
    expect(statuses).toEqual(['assigned', 'no_vacancy']);
    expect(t.notices).toContain('none');
  });
});

describe('criterion 2: the same company asking again gets the same number, no new audit log', () => {
  it('returns the already assigned number and does not append an audit log', async () => {
    const t = await setup();
    await t.registerNumber('+815000000001');
    const first = await t.assign({ tenantId: 'tenant-b', consent: consent() });
    const before = await t.assignCount();
    const second = await t.assign({ tenantId: 'tenant-b', consent: consent() });
    if (!first.ok || !second.ok || first.value.status !== 'assigned' || second.value.status !== 'already_assigned')
      throw new Error('unexpected');
    expect(second.value.assignment.phoneNumber).toBe(first.value.assignment.phoneNumber);
    expect(await t.assignCount()).toBe(before);
  });
});

describe('criterion 3: a request without consent is refused and the number stays vacant', () => {
  it('refuses a null consent and keeps the number vacant', async () => {
    const t = await setup();
    await t.registerNumber('+815000000001');
    const result = await t.assign({ tenantId: 'tenant-b', consent: null });
    expect(result.ok).toBe(false);
    expect(await t.repo.countVacancies(START)).toBe(1);
    expect(await t.lineOf('+815000000001')).toBeNull();
  });
  it('refuses an empty consent user and consent text version', async () => {
    const t = await setup();
    await t.registerNumber('+815000000001');
    expect((await t.assign({ tenantId: 'tenant-b', consent: consent('') })).ok).toBe(false);
    expect((await t.assign({ tenantId: 'tenant-b', consent: { ...consent(), consentTextVersion: ' ' } })).ok).toBe(
      false,
    );
    expect(await t.repo.countVacancies(START)).toBe(1);
  });
});

describe('criterion 5: reclaim and the 90 day cooldown', () => {
  it('a reclaimed number is not assignable at release, at 89 days, and is assignable at 90 days; inbound to it is refused', async () => {
    const t = await setup();
    await t.registerNumber('+815000000001');
    const assigned = await t.assign({ tenantId: 'tenant-b', consent: consent() });
    if (!assigned.ok || assigned.value.status !== 'assigned') throw new Error('unexpected');
    expect(await t.lineOf('+815000000001')).not.toBeNull();

    t.setNow(START);
    await t.reclaim('tenant-b', USER_OWNER);
    expect(await t.lineOf('+815000000001')).toBeNull();
    expect(await t.repo.countVacancies(START)).toBe(0);
    expect(await t.assign({ tenantId: 'tenant-c', consent: consent() })).toMatchObject({
      ok: true,
      value: { status: 'no_vacancy' },
    });

    const at89 = new Date(Date.parse(START) + 89 * DAY).toISOString();
    t.setNow(at89);
    expect(await t.assign({ tenantId: 'tenant-c', consent: consent() })).toMatchObject({
      ok: true,
      value: { status: 'no_vacancy' },
    });

    const at90 = new Date(Date.parse(START) + 90 * DAY).toISOString();
    t.setNow(at90);
    const reassigned = await t.assign({ tenantId: 'tenant-c', consent: consent(USER_OWNER, at90) });
    expect(reassigned).toMatchObject({ ok: true, value: { status: 'assigned' } });
  });
});

describe('operator-only registration and listing of the pool (use case level)', () => {
  it('refuses a non-superAdmin actor and lists the pool for the operator', async () => {
    const t = await setup();
    const denied = await phoneNumberPoolRegister({
      phoneNumberPoolRepository: t.repo,
      auditLogRepository: d1AuditLogRepository(t.sql),
      runtime: t.runtime,
    })(owner, {
      phoneNumber: '+815000000009',
      providerNumberId: 'PN-9',
      assignableFrom: START,
    });
    expect(denied).toEqual({ ok: false, error: { code: 'forbidden' } });
    expect(await phoneNumberPoolList({ phoneNumberPoolRepository: t.repo })(owner)).toEqual({
      ok: false,
      error: { code: 'forbidden' },
    });
    await t.registerNumber('+815000000001');
    expect(await t.registerAuditCount()).toBe(1);
    const listed = await phoneNumberPoolList({ phoneNumberPoolRepository: t.repo })(operator);
    expect(listed.ok && listed.value.map((r) => r.entry.phoneNumber)).toEqual(['+815000000001']);
  });
});

describe('criterion 5: inbound calls to a reclaimed number are rejected', () => {
  it('a validly signed call to the number connects before reclaim and is rejected with Reject after reclaim', async () => {
    const t = await setup();
    await t.registerNumber('+815000000001');
    const assigned = await t.assign({ tenantId: 'tenant-b', consent: consent() });
    if (!assigned.ok || assigned.value.status !== 'assigned') throw new Error('unexpected');

    const authToken = 'test-auth-token';
    const url = 'https://reply.example.test/api/phone/twilio/voice';
    const inbound = async (to: string) => {
      const params = { To: to, From: '+810000000099', CallSid: 'CA-inbound-1' };
      const signature = await computeTwilioSignature({ url, params, authToken });
      return handleTwilioVoiceWebhook({
        url,
        params,
        signature,
        authToken,
        startCall: async (callParams) =>
          (await t.lineOf(callParams.To ?? '')) === null ? null : 'wss://reply.example.test/media',
      });
    };

    expect(await inbound('+815000000001')).toEqual({
      status: 200,
      contentType: 'text/xml',
      body: '<Response><Connect><Stream url="wss://reply.example.test/media" /></Connect></Response>',
    });

    await t.reclaim('tenant-b', USER_OWNER);

    expect(await inbound('+815000000001')).toEqual({
      status: 200,
      contentType: 'text/xml',
      body: '<Response><Reject/></Response>',
    });
  });
});
