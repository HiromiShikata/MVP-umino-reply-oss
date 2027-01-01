import type { PhoneLine } from '../../../domain/entity/phone-line/PhoneLine';
import type { ReceptionHours } from '../../../domain/policy/ReceptionHours';
import type { PhoneLineRepository } from '../../../domain/usecase/adapter-interface/repository/PhoneLineRepository';
import type {
  PhoneNumberRemoval,
  PhoneNumberRepository,
} from '../../../domain/usecase/adapter-interface/repository/PhoneNumberRepository';
import { DEFAULT_PHONE_BUSINESS_HOURS_JSON } from '../../../domain/usecase/tenant-settings/TenantSettingsDefaults';
import type { SqlClient } from '../SqlClient';

export interface PhoneLineRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly organizationId: string | null;
  readonly receptionHours: ReceptionHours;
  readonly outOfHoursGuidance: string;
}

interface PhoneLineDbRow {
  id: string;
  tenant_id: string;
  organization_id: string | null;
  business_hours_json: string;
  out_of_hours_guidance: string;
}

const toRecord = (row: PhoneLineDbRow): PhoneLineRecord => {
  const stored = JSON.parse(row.business_hours_json) as Partial<ReceptionHours> & { start?: string; end?: string };
  const hours = { open: stored.start ?? stored.open, close: stored.end ?? stored.close };
  if (typeof hours.open !== 'string' || typeof hours.close !== 'string') {
    throw new Error(`phone line ${row.id} has no reception hours`);
  }
  return {
    id: row.id,
    tenantId: row.tenant_id,
    organizationId: row.organization_id,
    receptionHours: { open: hours.open, close: hours.close },
    outOfHoursGuidance: row.out_of_hours_guidance,
  };
};

const SELECT_LINE =
  'SELECT id, tenant_id, organization_id, business_hours_json, out_of_hours_guidance FROM phone_lines';

interface PhoneLineRow {
  id: string;
  tenant_id: string;
  organization_id: string | null;
  phone_number: string | null;
  business_hours_json: string;
  out_of_hours_guidance: string;
  handoff_destination: string | null;
  greeting_text: string;
  recording_consent_text: string;
  transcript_consent_text: string;
}

type PhoneCallLineRepository = PhoneLineRepository &
  PhoneNumberRepository & {
    listByTenant(tenantId: string): Promise<readonly PhoneLine[]>;
    findByInquiryId(inquiryId: string): Promise<PhoneLineRecord | null>;
    registerPhoneNumber(tenantId: string, phoneNumber: string, id: string): Promise<PhoneLine>;
    removePhoneNumber(tenantId: string, id: string): Promise<PhoneNumberRemoval>;
  };

export const d1PhoneLineRepository = (sql: SqlClient): PhoneCallLineRepository => ({
  async listByTenant(tenantId) {
    const rows = await sql.all<PhoneLineRow>(
      `SELECT id, tenant_id, organization_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination,
              greeting_text, recording_consent_text, transcript_consent_text
       FROM phone_lines WHERE tenant_id = ? ORDER BY phone_number, id`,
      [tenantId],
    );
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      organizationId: row.organization_id,
      phoneNumber: row.phone_number,
      businessHoursJson: row.business_hours_json,
      outOfHoursGuidance: row.out_of_hours_guidance,
      handoffDestination: row.handoff_destination,
      greetingText: row.greeting_text,
      recordingConsentText: row.recording_consent_text,
      transcriptConsentText: row.transcript_consent_text,
    }));
  },
  async findByTenant(tenantId) {
    const row = await sql.first<PhoneLineRow>(
      `SELECT id, tenant_id, organization_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination,
              greeting_text, recording_consent_text, transcript_consent_text
       FROM phone_lines WHERE tenant_id = ? ORDER BY id LIMIT 1`,
      [tenantId],
    );
    return row === null
      ? null
      : {
          id: row.id,
          tenantId: row.tenant_id,
          organizationId: row.organization_id,
          phoneNumber: row.phone_number,
          businessHoursJson: row.business_hours_json,
          outOfHoursGuidance: row.out_of_hours_guidance,
          handoffDestination: row.handoff_destination,
          greetingText: row.greeting_text,
          recordingConsentText: row.recording_consent_text,
          transcriptConsentText: row.transcript_consent_text,
        };
  },
  async save(line) {
    await sql.run(
      `INSERT INTO phone_lines (id, tenant_id, organization_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination,
                                greeting_text, recording_consent_text, transcript_consent_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         organization_id = excluded.organization_id,
         business_hours_json = excluded.business_hours_json,
         out_of_hours_guidance = excluded.out_of_hours_guidance,
         handoff_destination = excluded.handoff_destination,
         greeting_text = excluded.greeting_text,
         recording_consent_text = excluded.recording_consent_text,
         transcript_consent_text = excluded.transcript_consent_text`,
      [
        line.id,
        line.tenantId,
        line.organizationId,
        line.phoneNumber,
        line.businessHoursJson,
        line.outOfHoursGuidance,
        line.handoffDestination,
        line.greetingText,
        line.recordingConsentText,
        line.transcriptConsentText,
      ],
    );
  },
  async updateBusinessHoursByTenant(tenantId, businessHoursJson) {
    await sql.run('UPDATE phone_lines SET business_hours_json = ? WHERE tenant_id = ?', [businessHoursJson, tenantId]);
  },
  async registerPhoneNumber(tenantId, phoneNumber, id): Promise<PhoneLine> {
    const existing = await sql.first<PhoneLineRow>(
      'SELECT id, tenant_id, organization_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text FROM phone_lines WHERE tenant_id = ? AND phone_number IS NULL ORDER BY id LIMIT 1',
      [tenantId],
    );
    if (existing) {
      const numberedLines = await sql.all<{ id: string }>(
        'SELECT id FROM phone_lines WHERE tenant_id = ? AND phone_number IS NOT NULL',
        [tenantId],
      );
      const businessHoursJson =
        numberedLines.length === 0 ? DEFAULT_PHONE_BUSINESS_HOURS_JSON : existing.business_hours_json;
      await sql.run('UPDATE phone_lines SET phone_number = ?, business_hours_json = ? WHERE id = ?', [
        phoneNumber,
        businessHoursJson,
        existing.id,
      ]);
      return {
        id: existing.id,
        tenantId,
        organizationId: existing.organization_id,
        phoneNumber,
        businessHoursJson,
        outOfHoursGuidance: existing.out_of_hours_guidance,
        handoffDestination: existing.handoff_destination,
        greetingText: existing.greeting_text,
        recordingConsentText: existing.recording_consent_text,
        transcriptConsentText: existing.transcript_consent_text,
      } as PhoneLine;
    }
    const source = await sql.first<PhoneLineRow>('SELECT * FROM phone_lines WHERE tenant_id = ? ORDER BY id LIMIT 1', [
      tenantId,
    ]);
    const values = [
      id,
      tenantId,
      phoneNumber,
      source?.organization_id ?? null,
      source?.business_hours_json ?? DEFAULT_PHONE_BUSINESS_HOURS_JSON,
      source?.out_of_hours_guidance ?? '',
      source?.handoff_destination ?? null,
      source?.greeting_text ?? '',
      source?.recording_consent_text ?? '',
      source?.transcript_consent_text ?? '',
    ];
    await sql.run(
      'INSERT INTO phone_lines (id, tenant_id, phone_number, organization_id, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      values,
    );
    return {
      id,
      tenantId,
      organizationId: values[3],
      phoneNumber,
      businessHoursJson: values[4],
      outOfHoursGuidance: values[5],
      handoffDestination: values[6],
      greetingText: values[7],
      recordingConsentText: values[8],
      transcriptConsentText: values[9],
    } as PhoneLine;
  },
  async removePhoneNumber(tenantId, id) {
    const row = await sql.first<{ phone_number: string | null }>(
      'SELECT phone_number FROM phone_lines WHERE id = ? AND tenant_id = ?',
      [id, tenantId],
    );
    if (row === null) return 'not_found';
    if (row.phone_number === null) return 'already_removed';
    await sql.run('UPDATE phone_lines SET phone_number = NULL WHERE id = ?', [id]);
    return 'removed';
  },
  async findByPhoneNumber(phoneNumber: string): Promise<PhoneLine | null> {
    const row = await sql.first<PhoneLineRow>(
      `SELECT id, tenant_id, organization_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text FROM phone_lines WHERE phone_number = ?`,
      [phoneNumber],
    );
    return row === null
      ? null
      : {
          id: row.id,
          tenantId: row.tenant_id,
          organizationId: row.organization_id,
          phoneNumber: row.phone_number,
          businessHoursJson: row.business_hours_json,
          outOfHoursGuidance: row.out_of_hours_guidance,
          handoffDestination: row.handoff_destination,
          greetingText: row.greeting_text,
          recordingConsentText: row.recording_consent_text,
          transcriptConsentText: row.transcript_consent_text,
        };
  },
  async findByInquiryId(inquiryId: string): Promise<PhoneLineRecord | null> {
    const row = await sql.first<PhoneLineDbRow>(
      `${SELECT_LINE} WHERE id = (SELECT phone_line_id FROM inquiries WHERE id = ?)`,
      [inquiryId],
    );
    return row === null ? null : toRecord(row);
  },
});
