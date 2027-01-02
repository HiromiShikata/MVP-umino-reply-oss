import type { PhoneLine } from '../../../domain/entity/phone-line/PhoneLine';
import {
  type PhoneReceptionMode,
  type PhoneRecordingMode,
  parsePhoneReceptionMode,
  parsePhoneRecordingMode,
} from '../../../domain/entity/phone-line/PhoneLineModes';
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
  readonly receptionMode: PhoneReceptionMode;
  readonly recordingMode: PhoneRecordingMode;
}

interface PhoneLineRow {
  id: string;
  tenant_id: string;
  organization_id: string | null;
  phone_number: string | null;
  business_hours_json: string;
  out_of_hours_guidance: string;
  handoff_destination: string | null;
  greeting_text: string;
  reception_mode: string;
  recording_mode: string;
}

const LINE_COLUMNS =
  'id, tenant_id, organization_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, reception_mode, recording_mode';

const toPhoneLine = (row: PhoneLineRow): PhoneLine => ({
  id: row.id,
  tenantId: row.tenant_id,
  organizationId: row.organization_id,
  phoneNumber: row.phone_number,
  businessHoursJson: row.business_hours_json,
  outOfHoursGuidance: row.out_of_hours_guidance,
  handoffDestination: row.handoff_destination,
  greetingText: row.greeting_text,
  receptionMode: parsePhoneReceptionMode(row.reception_mode),
  recordingMode: parsePhoneRecordingMode(row.recording_mode),
});

const toRecord = (row: PhoneLineRow): PhoneLineRecord => {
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
    receptionMode: parsePhoneReceptionMode(row.reception_mode),
    recordingMode: parsePhoneRecordingMode(row.recording_mode),
  };
};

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
      `SELECT ${LINE_COLUMNS} FROM phone_lines WHERE tenant_id = ? ORDER BY phone_number, id`,
      [tenantId],
    );
    return rows.map(toPhoneLine);
  },
  async findByTenant(tenantId) {
    const row = await sql.first<PhoneLineRow>(
      `SELECT ${LINE_COLUMNS} FROM phone_lines WHERE tenant_id = ? ORDER BY id LIMIT 1`,
      [tenantId],
    );
    return row === null ? null : toPhoneLine(row);
  },
  async save(line) {
    await sql.run(
      `INSERT INTO phone_lines (id, tenant_id, organization_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination,
                                greeting_text, reception_mode, recording_mode)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         organization_id = excluded.organization_id,
         business_hours_json = excluded.business_hours_json,
         out_of_hours_guidance = excluded.out_of_hours_guidance,
         handoff_destination = excluded.handoff_destination,
         greeting_text = excluded.greeting_text,
         reception_mode = excluded.reception_mode,
         recording_mode = excluded.recording_mode`,
      [
        line.id,
        line.tenantId,
        line.organizationId,
        line.phoneNumber,
        line.businessHoursJson,
        line.outOfHoursGuidance,
        line.handoffDestination,
        line.greetingText,
        line.receptionMode,
        line.recordingMode,
      ],
    );
  },
  async updateBusinessHoursByTenant(tenantId, businessHoursJson) {
    await sql.run('UPDATE phone_lines SET business_hours_json = ? WHERE tenant_id = ?', [businessHoursJson, tenantId]);
  },
  async registerPhoneNumber(tenantId, phoneNumber, id): Promise<PhoneLine> {
    const existing = await sql.first<PhoneLineRow>(
      `SELECT ${LINE_COLUMNS} FROM phone_lines WHERE tenant_id = ? AND phone_number IS NULL ORDER BY id LIMIT 1`,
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
      return { ...toPhoneLine(existing), phoneNumber, businessHoursJson };
    }
    const source = await sql.first<PhoneLineRow>('SELECT * FROM phone_lines WHERE tenant_id = ? ORDER BY id LIMIT 1', [
      tenantId,
    ]);
    const line: PhoneLine = {
      id,
      tenantId,
      organizationId: source?.organization_id ?? null,
      phoneNumber,
      businessHoursJson: source?.business_hours_json ?? DEFAULT_PHONE_BUSINESS_HOURS_JSON,
      outOfHoursGuidance: source?.out_of_hours_guidance ?? '',
      handoffDestination: source?.handoff_destination ?? null,
      greetingText: source?.greeting_text ?? '',
      receptionMode: source === null ? 'answer_registered' : parsePhoneReceptionMode(source.reception_mode),
      recordingMode: source === null ? 'ask_consent' : parsePhoneRecordingMode(source.recording_mode),
    };
    await sql.run(
      `INSERT INTO phone_lines (id, tenant_id, phone_number, organization_id, business_hours_json, out_of_hours_guidance, handoff_destination,
                                greeting_text, reception_mode, recording_mode)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        line.id,
        line.tenantId,
        line.phoneNumber,
        line.organizationId,
        line.businessHoursJson,
        line.outOfHoursGuidance,
        line.handoffDestination,
        line.greetingText,
        line.receptionMode,
        line.recordingMode,
      ],
    );
    return line;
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
    const row = await sql.first<PhoneLineRow>(`SELECT ${LINE_COLUMNS} FROM phone_lines WHERE phone_number = ?`, [
      phoneNumber,
    ]);
    return row === null ? null : toPhoneLine(row);
  },
  async findByInquiryId(inquiryId: string): Promise<PhoneLineRecord | null> {
    const row = await sql.first<PhoneLineRow>(
      `SELECT ${LINE_COLUMNS} FROM phone_lines WHERE id = (SELECT phone_line_id FROM inquiries WHERE id = ?)`,
      [inquiryId],
    );
    return row === null ? null : toRecord(row);
  },
});
