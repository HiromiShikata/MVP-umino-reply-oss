import type {
  PhoneNumberAssignment,
  PhoneNumberPoolEntry,
} from '../../../domain/entity/phone-number-pool/PhoneNumberPool';
import type {
  ClaimResult,
  PhoneNumberPoolRepository,
  PhoneNumberPoolRow,
} from '../../../domain/usecase/adapter-interface/repository/PhoneNumberPoolRepository';
import type { SqlClient } from '../SqlClient';

interface PoolDbRow {
  id: string;
  phone_number: string;
  provider_number_id: string;
  assignable_from: string;
}

interface AssignmentDbRow {
  id: string;
  tenant_id: string;
  phone_number: string;
  phone_line_id: string;
  consent_user_id: string;
  consented_at: string;
  consent_text_version: string;
  assigned_at: string;
  released_at: string | null;
  cooldown_until: string | null;
}

const toEntry = (row: PoolDbRow): PhoneNumberPoolEntry => ({
  id: row.id,
  phoneNumber: row.phone_number,
  providerNumberId: row.provider_number_id,
  assignableFrom: row.assignable_from,
});

const toAssignment = (row: AssignmentDbRow): PhoneNumberAssignment => ({
  id: row.id,
  tenantId: row.tenant_id,
  phoneNumber: row.phone_number,
  phoneLineId: row.phone_line_id,
  consent: {
    consentUserId: row.consent_user_id,
    consentedAt: row.consented_at,
    consentTextVersion: row.consent_text_version,
  },
  assignedAt: row.assigned_at,
  releasedAt: row.released_at,
  cooldownUntil: row.cooldown_until,
});

const VACANT_PREDICATE = `p.assignable_from <= ?
  AND NOT EXISTS (SELECT 1 FROM phone_lines l WHERE l.phone_number = p.phone_number)
  AND NOT EXISTS (SELECT 1 FROM phone_number_assignments a WHERE a.phone_number = p.phone_number AND a.cooldown_until > ?)`;

const isUniqueViolation = (error: unknown): string | null => {
  const message = error instanceof Error ? error.message : String(error);
  if (!message.includes('UNIQUE constraint failed')) return null;
  if (message.includes('phone_lines')) return 'number';
  if (message.includes('phone_number_assignments')) return 'tenant';
  return 'other';
};

export const d1PhoneNumberPoolRepository = (sql: SqlClient): PhoneNumberPoolRepository => ({
  async findPoolNumber(phoneNumber) {
    const row = await sql.first<PoolDbRow>(
      'SELECT id, phone_number, provider_number_id, assignable_from FROM phone_number_pool WHERE phone_number = ?',
      [phoneNumber],
    );
    return row === null ? null : toEntry(row);
  },
  async registerPoolNumber(entry, registeredAtIso) {
    await sql.run(
      'INSERT INTO phone_number_pool (id, phone_number, provider_number_id, assignable_from, registered_at) VALUES (?, ?, ?, ?, ?)',
      [entry.id, entry.phoneNumber, entry.providerNumberId, entry.assignableFrom, registeredAtIso],
    );
  },
  async listPool(): Promise<PhoneNumberPoolRow[]> {
    const rows = await sql.all<PoolDbRow & { assigned_tenant_id: string | null; cooldown_until: string | null }>(
      `SELECT p.id, p.phone_number, p.provider_number_id, p.assignable_from,
        (SELECT l.tenant_id FROM phone_lines l WHERE l.phone_number = p.phone_number) AS assigned_tenant_id,
        (SELECT MAX(a.cooldown_until) FROM phone_number_assignments a WHERE a.phone_number = p.phone_number AND a.released_at IS NOT NULL) AS cooldown_until
       FROM phone_number_pool p ORDER BY p.phone_number`,
    );
    return rows.map((row) => ({
      entry: toEntry(row),
      assignedTenantId: row.assigned_tenant_id,
      cooldownUntil: row.cooldown_until,
    }));
  },
  async findVacantCandidates(nowIso, limit) {
    const rows = await sql.all<PoolDbRow>(
      `SELECT p.id, p.phone_number, p.provider_number_id, p.assignable_from FROM phone_number_pool p
       WHERE ${VACANT_PREDICATE} ORDER BY p.phone_number LIMIT ?`,
      [nowIso, nowIso, limit],
    );
    return rows.map(toEntry);
  },
  async countVacancies(nowIso) {
    const row = await sql.first<{ n: number }>(
      `SELECT COUNT(*) AS n FROM phone_number_pool p WHERE ${VACANT_PREDICATE}`,
      [nowIso, nowIso],
    );
    return row?.n ?? 0;
  },
  async findActiveAssignment(tenantId) {
    const row = await sql.first<AssignmentDbRow>(
      'SELECT * FROM phone_number_assignments WHERE tenant_id = ? AND released_at IS NULL',
      [tenantId],
    );
    return row === null ? null : toAssignment(row);
  },
  async claimNumber(assignment, businessHoursJson): Promise<ClaimResult> {
    try {
      await sql.run(
        "INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance) VALUES (?, ?, ?, ?, '')",
        [assignment.phoneLineId, assignment.tenantId, assignment.phoneNumber, businessHoursJson],
      );
    } catch (error) {
      if (isUniqueViolation(error) === 'number') return 'number_taken';
      throw error;
    }
    try {
      await sql.run(
        'INSERT INTO phone_number_assignments (id, tenant_id, phone_number, phone_line_id, consent_user_id, consented_at, consent_text_version, assigned_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          assignment.id,
          assignment.tenantId,
          assignment.phoneNumber,
          assignment.phoneLineId,
          assignment.consent.consentUserId,
          assignment.consent.consentedAt,
          assignment.consent.consentTextVersion,
          assignment.assignedAt,
        ],
      );
    } catch (error) {
      await sql.run('DELETE FROM phone_lines WHERE id = ?', [assignment.phoneLineId]);
      if (isUniqueViolation(error) === 'tenant') return 'tenant_already_assigned';
      throw error;
    }
    return 'claimed';
  },
  async releaseAssignment(tenantId, releasedAtIso, cooldownUntilIso) {
    const row = await sql.first<AssignmentDbRow>(
      'SELECT * FROM phone_number_assignments WHERE tenant_id = ? AND released_at IS NULL',
      [tenantId],
    );
    if (row === null) return null;
    await sql.run('UPDATE phone_number_assignments SET released_at = ?, cooldown_until = ? WHERE id = ?', [
      releasedAtIso,
      cooldownUntilIso,
      row.id,
    ]);
    await sql.run('UPDATE phone_lines SET phone_number = NULL WHERE id = ?', [row.phone_line_id]);
    return toAssignment({ ...row, released_at: releasedAtIso, cooldown_until: cooldownUntilIso });
  },
});
