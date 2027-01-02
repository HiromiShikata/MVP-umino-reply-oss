import { describe, expect, it } from 'vitest';
import type { AuthenticatedActor } from '../../../domain/policy/AuthenticatedActor';
import { phoneLineUpdate } from '../../../domain/usecase/tenant-settings/PhoneLineUpdate';
import { webCryptoRuntime } from '../../crypto/WebCryptoRuntime';
import {
  createFixtureDatabase,
  ORG_SALES,
  TENANT_OTHER,
  TENANT_SAMPLE_KOBO,
  USER_OWNER,
} from '../../endpoint/rest/testing/AppFixture';
import { nodeSqliteClient } from '../sqlite/NodeSqliteClient';
import { d1AuditLogRepository } from './D1AuditLogRepository';
import { d1OrganizationRepository } from './D1OrganizationRepository';
import { d1PhoneLineRepository } from './D1PhoneLineRepository';
import { d1TenantRepository } from './D1TenantRepository';

const actor: AuthenticatedActor = {
  userId: USER_OWNER,
  tenantId: TENANT_SAMPLE_KOBO,
  roleKind: 'owner',
  permissions: [],
};

const runtime = () => webCryptoRuntime(() => new Date('2026-12-28T00:00:00.000Z'));

const savedSettings = {
  businessHoursJson: '{"start":"10:00","end":"18:00"}',
  outOfHoursGuidance: 'Please call again during business hours.',
  handoffDestination: '+81-3-0000-0000',
  greetingText: 'Hello, this is Acme Clinic.',
  organizationId: ORG_SALES,
};

const updateSettings = (sql: ReturnType<typeof nodeSqliteClient>) =>
  phoneLineUpdate({
    phoneLineRepository: d1PhoneLineRepository(sql),
    tenantRepository: d1TenantRepository(sql),
    organizationRepository: d1OrganizationRepository(sql),
    auditLogRepository: d1AuditLogRepository(sql),
    runtime: runtime(),
  });

describe('d1PhoneLineRepository', () => {
  it('applies saved phone settings to every number owned by the tenant and leaves another tenant unchanged', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text, organization_id)
      VALUES
        ('phone-sample-kobo-1', '${TENANT_SAMPLE_KOBO}', '+15550100001', '{"start":"08:00","end":"17:00"}', 'old guidance', '+81-3-1111-1111', 'old greeting', 'old recording', 'old transcript', NULL),
        ('phone-sample-kobo-2', '${TENANT_SAMPLE_KOBO}', '+15550100002', '{"start":"08:00","end":"17:00"}', 'old guidance', '+81-3-1111-1111', 'old greeting', 'old recording', 'old transcript', NULL),
        ('phone-other-1', '${TENANT_OTHER}', '+15550100003', '{"start":"07:00","end":"16:00"}', 'other guidance', '+81-3-2222-2222', 'other greeting', 'other recording', 'other transcript', NULL);
    `);

    const sql = nodeSqliteClient(db);
    await updateSettings(sql)(actor, TENANT_SAMPLE_KOBO, savedSettings);
    const repository = d1PhoneLineRepository(sql);

    expect(await repository.findByPhoneNumber('+15550100001')).toMatchObject(savedSettings);
    expect(await repository.findByPhoneNumber('+15550100002')).toMatchObject(savedSettings);
    expect(await repository.findByPhoneNumber('+15550100003')).toEqual({
      id: 'phone-other-1',
      tenantId: TENANT_OTHER,
      organizationId: null,
      phoneNumber: '+15550100003',
      businessHoursJson: '{"start":"07:00","end":"16:00"}',
      outOfHoursGuidance: 'other guidance',
      handoffDestination: '+81-3-2222-2222',
      greetingText: 'other greeting',
      receptionMode: 'answer_registered',
      recordingMode: 'ask_consent',
    });
  });

  it('saves and reads the reception and recording modes of a line', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text, organization_id)
      VALUES ('phone-sample-kobo-1', '${TENANT_SAMPLE_KOBO}', '+15550100001', '{"start":"08:00","end":"17:00"}', '', NULL, '', '', '', NULL);
    `);
    const sql = nodeSqliteClient(db);
    const repository = d1PhoneLineRepository(sql);
    const line = await repository.findByPhoneNumber('+15550100001');
    if (line === null) throw new Error('inserted line is missing');
    await repository.save({ ...line, receptionMode: 'listen_only', recordingMode: 'announce_recording' });
    expect(await repository.findByPhoneNumber('+15550100001')).toMatchObject({
      receptionMode: 'listen_only',
      recordingMode: 'announce_recording',
    });
  });

  it('registers a second number with the tenant saved settings including reception hours', async () => {
    const { db } = await createFixtureDatabase();
    const sql = nodeSqliteClient(db);
    const repository = d1PhoneLineRepository(sql);

    await repository.registerPhoneNumber(TENANT_SAMPLE_KOBO, '+15550100003', 'phone-sample-kobo-1');
    await updateSettings(sql)(actor, TENANT_SAMPLE_KOBO, savedSettings);
    await repository.registerPhoneNumber(TENANT_SAMPLE_KOBO, '+15550100004', 'phone-sample-kobo-2');

    expect(await repository.findByPhoneNumber('+15550100004')).toMatchObject(savedSettings);
  });

  it('uses the default reception hours when the first number reuses an unnumbered saved line', async () => {
    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, organization_id)
      VALUES ('phone-sample-kobo-unset', '${TENANT_SAMPLE_KOBO}', NULL, '${savedSettings.businessHoursJson}', '${savedSettings.outOfHoursGuidance}', '${savedSettings.handoffDestination}', '${savedSettings.greetingText}', '${savedSettings.organizationId}');
    `);

    const sql = nodeSqliteClient(db);
    const repository = d1PhoneLineRepository(sql);

    await repository.registerPhoneNumber(TENANT_SAMPLE_KOBO, '+15550100005', 'phone-sample-kobo-5');

    expect(await repository.findByPhoneNumber('+15550100005')).toMatchObject({
      ...savedSettings,
      phoneNumber: '+15550100005',
      businessHoursJson: '{"start":"09:00","end":"22:00"}',
    });
  });
});
