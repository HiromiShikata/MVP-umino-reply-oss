import type {
  RetentionRepository,
  TenantRetentionPolicy,
} from '../../../domain/usecase/adapter-interface/repository/RetentionRepository';
import type { SqlClient } from '../SqlClient';
import { deleteDependentsStatements } from './InquiryDependents';

interface PolicyRow {
  id: string;
  recording_retention_days: number;
  transcript_retention_days: number;
}

interface RecordingKeyRow {
  recording_storage_key: string;
}

const EXPIRED_INQUIRIES = 'SELECT id FROM inquiries WHERE tenant_id = ? AND created_at < ?';

export const d1RetentionRepository = (sql: SqlClient): RetentionRepository => ({
  async listTenantPolicies(): Promise<TenantRetentionPolicy[]> {
    const rows = await sql.all<PolicyRow>(
      'SELECT id, recording_retention_days, transcript_retention_days FROM tenants ORDER BY id',
    );
    return rows.map((row) => ({
      tenantId: row.id,
      recordingRetentionDays: row.recording_retention_days,
      transcriptRetentionDays: row.transcript_retention_days,
    }));
  },
  async listRecordingKeysStartedBefore(tenantId, cutoffIso) {
    const rows = await sql.all<RecordingKeyRow>(
      `SELECT recording_storage_key FROM inquiry_calls
       WHERE recording_storage_key IS NOT NULL AND started_at < ?
         AND inquiry_id IN (SELECT id FROM inquiries WHERE tenant_id = ?)`,
      [cutoffIso, tenantId],
    );
    return rows.map((row) => row.recording_storage_key);
  },
  async listRecordingKeysOfInquiriesCreatedBefore(tenantId, cutoffIso) {
    const rows = await sql.all<RecordingKeyRow>(
      `SELECT recording_storage_key FROM inquiry_calls
       WHERE recording_storage_key IS NOT NULL
         AND inquiry_id IN (SELECT id FROM inquiries WHERE tenant_id = ? AND created_at < ?)`,
      [tenantId, cutoffIso],
    );
    return rows.map((row) => row.recording_storage_key);
  },
  async clearRecordingsStartedBefore(tenantId, cutoffIso) {
    const counted = await sql.first<{ total: number }>(
      `SELECT COUNT(*) AS total FROM inquiry_calls
       WHERE recording_storage_key IS NOT NULL AND started_at < ?
         AND inquiry_id IN (SELECT id FROM inquiries WHERE tenant_id = ?)`,
      [cutoffIso, tenantId],
    );
    await sql.run(
      `UPDATE inquiry_calls SET recording_storage_key = NULL
       WHERE recording_storage_key IS NOT NULL AND started_at < ?
         AND inquiry_id IN (SELECT id FROM inquiries WHERE tenant_id = ?)`,
      [cutoffIso, tenantId],
    );
    return counted?.total ?? 0;
  },
  async deleteInquiriesCreatedBefore(tenantId, cutoffIso) {
    const counted = await sql.first<{ total: number }>(
      `SELECT COUNT(*) AS total FROM inquiries WHERE tenant_id = ? AND created_at < ?`,
      [tenantId, cutoffIso],
    );
    const params = [tenantId, cutoffIso] as const;
    for (const statement of deleteDependentsStatements(`(${EXPIRED_INQUIRIES})`)) {
      await sql.run(statement, [...params]);
    }
    await sql.run(
      `DELETE FROM inquiry_message_knowledge_documents WHERE inquiry_message_id IN
         (SELECT m.id FROM inquiry_messages m WHERE m.inquiry_id IN (${EXPIRED_INQUIRIES}))`,
      [...params],
    );
    await sql.run(`DELETE FROM inquiry_messages WHERE inquiry_id IN (${EXPIRED_INQUIRIES})`, [...params]);
    await sql.run(
      `DELETE FROM inquiry_call_transcript_segments WHERE inquiry_call_id IN
         (SELECT c.id FROM inquiry_calls c WHERE c.inquiry_id IN (${EXPIRED_INQUIRIES}))`,
      [...params],
    );
    await sql.run(`DELETE FROM inquiry_calls WHERE inquiry_id IN (${EXPIRED_INQUIRIES})`, [...params]);
    await sql.run(`DELETE FROM inquiry_handoffs WHERE inquiry_id IN (${EXPIRED_INQUIRIES})`, [...params]);
    await sql.run(`UPDATE ai_usage_records SET inquiry_id = NULL WHERE inquiry_id IN (${EXPIRED_INQUIRIES})`, [
      ...params,
    ]);
    await sql.run('DELETE FROM inquiries WHERE tenant_id = ? AND created_at < ?', [...params]);
    return counted?.total ?? 0;
  },
});
