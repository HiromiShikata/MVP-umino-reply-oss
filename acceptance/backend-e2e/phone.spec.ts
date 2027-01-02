import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { apiContext, apiJson, expectStatus, markNotRun, seedAccount, signIn, tenantList } from '../helpers';
import { queryLocalDatabase, writeLocalDatabase } from '../local-database';

export type PhoneScenario = {
  readonly recordingConsent: 'accept' | 'refuse' | 'unclear';
  readonly transcriptConsent: 'accept' | 'refuse';
  readonly questions: readonly string[];
  readonly line?: string;
};

export type PhoneCallRecord = {
  readonly spokenByProduct: readonly string[];
  readonly replyDelaysMs: readonly number[];
  readonly recordingStored: boolean;
  readonly transcriptStored: boolean;
};

export type PhoneSimulator = {
  readonly place: (scenario: PhoneScenario) => Promise<PhoneCallRecord>;
  readonly measureReplyDelays: (
    scenarios: readonly PhoneScenario[],
    linesAtOnce: number,
  ) => Promise<{
    replyDelaysMs: number[];
    answeredCalls: number;
  }>;
};

const greeting = 'お電話ありがとうございます。株式会社星砂ラボです。';
const recordingQuestion = '通話内容を録音し、文字にして対応に利用してもよろしいでしょうか。';
const transcriptQuestion = '通話内容を文字にして対応に利用してもよろしいでしょうか。';
const phoneHandoff = '担当者からご連絡します。お電話番号をお聞かせください。';
const knownQuestion = '営業時間を教えてください。';
const unknownQuestion = 'この件の社内の見積もり金額を教えてください。';

const simulatorPath = process.env.ACCEPTANCE_PHONE_SIMULATOR;

const loadSimulator = async (): Promise<PhoneSimulator> => {
  if (!simulatorPath) markNotRun("the phone unit's call simulator is absent (no --phone-simulator given)");
  const loaded = (await import(pathToFileURL(simulatorPath ?? markNotRun('no simulator')).href)) as {
    simulator?: PhoneSimulator;
  };
  if (!loaded.simulator) throw new Error('the phone simulator module must export `simulator`');
  return loaded.simulator;
};

test('a call starts with the greeting and asks for recording before the matter', async () => {
  const simulator = await loadSimulator();
  const record = await simulator.place({
    recordingConsent: 'accept',
    transcriptConsent: 'accept',
    questions: [knownQuestion],
  });
  expect(record.spokenByProduct[0]).toBe(greeting);
  const recordingAt = record.spokenByProduct.indexOf(recordingQuestion);
  expect(recordingAt, 'the recording question is asked').toBeGreaterThan(0);
  expect(recordingAt).toBeLessThan(record.spokenByProduct.length - 1);
});

test('a call refused for recording is asked about transcription, and a call refused for both stores nothing', async () => {
  const simulator = await loadSimulator();
  const record = await simulator.place({
    recordingConsent: 'refuse',
    transcriptConsent: 'refuse',
    questions: [knownQuestion],
  });
  expect(record.spokenByProduct).toContain(transcriptQuestion);
  expect(record.recordingStored).toBe(false);
  expect(record.transcriptStored).toBe(false);
});

test('a recording question answered unclearly three times is asked three times, then counts as refused', async () => {
  const simulator = await loadSimulator();
  const record = await simulator.place({
    recordingConsent: 'unclear',
    transcriptConsent: 'refuse',
    questions: [knownQuestion],
  });
  expect(record.spokenByProduct.filter((line) => line === recordingQuestion)).toHaveLength(3);
  expect(record.spokenByProduct).toContain(transcriptQuestion);
  expect(record.recordingStored).toBe(false);
  expect(record.transcriptStored).toBe(false);
});

test('a question without a source is handed off with the phone sentence', async () => {
  const simulator = await loadSimulator();
  const record = await simulator.place({
    recordingConsent: 'accept',
    transcriptConsent: 'accept',
    questions: [unknownQuestion],
  });
  expect(record.spokenByProduct).toContain(phoneHandoff);
});

test('recording access requires sign-in, permission, and a viewable organization, and playback is audited', async () => {
  const simulator = await loadSimulator();
  const record = await simulator.place({
    recordingConsent: 'accept',
    transcriptConsent: 'accept',
    questions: [knownQuestion],
  });
  if (!record.recordingStored) markNotRun('the phone item produced no recording');
  const api = await apiContext(process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808');
  const anonymous = await apiContext(process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808');
  let staff = await apiContext(process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808');
  let staffUserId = '';
  let roleId = '';
  let originalStaff:
    | {
        roleId: string;
        status: 'active' | 'suspended';
        organizationIds: readonly string[];
        viewableOrganizationIds: readonly string[];
      }
    | undefined;
  let originalOrganizationId: string | null | undefined;
  let tenantId = '';
  let inquiryId = '';
  try {
    await signIn(api, await seedAccount('owner'));
    const tenant = (await tenantList(api))[0];
    if (!tenant) throw new Error('the product API returned no tenant for the recording check');
    tenantId = tenant.id;
    const calls = await apiJson<{ calls: Array<{ inquiryId: string; hasRecording: boolean }> }>(
      api,
      'GET',
      `/api/v1/tenants/${tenant.id}/calls`,
    );
    const call = calls.calls.find((candidate) => candidate.hasRecording);
    if (!call) {
      markNotRun('the phone item produced no stored recording visible to the staff API');
      return;
    }
    inquiryId = call.inquiryId;
    const recordingPath = `/api/v1/tenants/${tenant.id}/calls/${call.inquiryId}/recording`;
    const refused = await anonymous.get(recordingPath, { maxRedirects: 0 });
    expect(refused.status(), 'a request without a session is refused').toBe(401);
    await signIn(staff, await seedAccount('staff'));
    const withoutPermission = await staff.get(recordingPath, { maxRedirects: 0 });
    expect(withoutPermission.status(), 'a user without CallRecordManagement is refused').toBe(403);
    const originalInquiry = queryLocalDatabase<{ organization_id: string | null }>(
      `SELECT organization_id FROM inquiries WHERE id = '${call.inquiryId.replaceAll("'", "''")}'`,
    )[0];
    if (!originalInquiry) throw new Error('the recording inquiry is absent from the local database');
    originalOrganizationId = originalInquiry.organization_id;
    writeLocalDatabase(
      `UPDATE inquiries SET organization_id = 'org-sales' WHERE id = '${call.inquiryId.replaceAll("'", "''")}'`,
    );
    const users = await apiJson<{
      users: Array<{ id: string; email: string; roleId: string; status: 'active' | 'suspended' }>;
    }>(api, 'GET', `/api/v1/tenants/${tenant.id}/users`);
    const staffAccount = await seedAccount('staff');
    const staffUser = users.users.find((candidate) => candidate.email === staffAccount.email);
    if (!staffUser) throw new Error('the seeded staff user is absent from the user list');
    staffUserId = staffUser.id;
    const detail = await apiJson<{
      user: { roleId: string; status: 'active' | 'suspended' };
      organizationIds: readonly string[];
      viewableOrganizationIds: readonly string[];
    }>(api, 'GET', `/api/v1/tenants/${tenant.id}/users/${staffUser.id}`);
    originalStaff = {
      roleId: detail.user.roleId,
      status: detail.user.status,
      organizationIds: detail.organizationIds,
      viewableOrganizationIds: detail.viewableOrganizationIds,
    };
    const role = await apiJson<{ role: { id: string } }>(api, 'POST', `/api/v1/tenants/${tenant.id}/roles`, {
      name: `Recording access ${Date.now()}`,
      permissions: ['CallRecordManagement'],
    });
    roleId = role.role.id;
    await apiJson(api, 'PUT', `/api/v1/tenants/${tenant.id}/users/${staffUser.id}`, {
      roleId,
      status: originalStaff.status,
      organizationIds: originalStaff.organizationIds,
      viewableOrganizationIds: ['org-production'],
    });
    await staff.dispose();
    staff = await apiContext(process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808');
    await signIn(staff, staffAccount);
    const hiddenOrganization = await staff.get(recordingPath, { maxRedirects: 0 });
    expect(hiddenOrganization.status(), 'a user cannot play a recording in an unviewable organization').toBe(404);
    await apiJson(api, 'PUT', `/api/v1/tenants/${tenant.id}/users/${staffUser.id}`, {
      roleId,
      status: originalStaff.status,
      organizationIds: originalStaff.organizationIds,
      viewableOrganizationIds: ['org-sales'],
    });
    const staffPlayback = await staff.get(recordingPath, { maxRedirects: 0 });
    expect(staffPlayback.status(), 'a user with permission and organization visibility can play the recording').toBe(
      200,
    );
    expect(staffPlayback.headers()['content-type']).toContain('audio/');
    expect((await staffPlayback.body()).length).toBeGreaterThan(0);
    const played = await api.get(recordingPath, { maxRedirects: 0 });
    expect(played.status(), 'the owner can play the recording').toBe(200);
    expect(played.headers()['content-type']).toContain('audio/');
    expect((await played.body()).length).toBeGreaterThan(0);
    const auditLogs = await apiJson<Record<string, unknown>>(api, 'GET', `/api/v1/tenants/${tenant.id}/audit-logs`);
    const entries = Object.values(auditLogs).find((value) => Array.isArray(value)) as
      | Array<{ action: string; targetId: string }>
      | undefined;
    expect(
      entries?.some((entry) => entry.action === 'call.recording.play' && entry.targetId === call.inquiryId),
      'the playback is in the audit log',
    ).toBe(true);
  } finally {
    if (originalStaff && staffUserId && tenantId)
      await apiJson(api, 'PUT', `/api/v1/tenants/${tenantId}/users/${staffUserId}`, originalStaff);
    if (roleId && tenantId) await expectStatus(api, 'DELETE', `/api/v1/tenants/${tenantId}/roles/${roleId}`, 204);
    if (inquiryId && originalOrganizationId !== undefined)
      writeLocalDatabase(
        `UPDATE inquiries SET organization_id = ${originalOrganizationId === null ? 'NULL' : `'${originalOrganizationId.replaceAll("'", "''")}'`} WHERE id = '${inquiryId.replaceAll("'", "''")}'`,
      );
    await api.dispose();
    await anonymous.dispose();
    await staff.dispose();
  }
});

test('reply delay of 30 calls stays within two seconds', async () => {
  const simulator = await loadSimulator();
  const result = await simulator.measureReplyDelays(
    Array.from({ length: 30 }, () => ({
      recordingConsent: 'accept',
      transcriptConsent: 'accept',
      questions: [knownQuestion],
    })),
    6,
  );
  const sorted = [...result.replyDelaysMs].sort((left, right) => left - right);
  const p90 = sorted[Math.min(sorted.length, Math.ceil(0.9 * sorted.length)) - 1] ?? Number.NaN;
  console.log(`phone reply delays: n=${sorted.length} p90=${Math.round(p90)} ms`);
  expect(result.answeredCalls).toBe(30);
  expect(sorted.length).toBeGreaterThanOrEqual(30);
  expect(p90).toBeLessThanOrEqual(2000);
});
