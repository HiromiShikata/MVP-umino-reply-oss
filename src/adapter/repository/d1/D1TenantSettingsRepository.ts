import type { TenantSettings } from '../../../domain/entity/tenant-settings/TenantSettings';
import type { TenantSettingsRepository } from '../../../domain/usecase/adapter-interface/repository/TenantSettingsRepository';
import type { SqlClient } from '../SqlClient';
import { sumStoredAiCostMicroYen } from './D1AiUsage';

interface TenantSettingsRow {
  id: string;
  name: string;
  contact_email: string | null;
  recording_retention_days: number;
  transcript_retention_days: number;
  ai_monthly_limit_yen: number;
}

export const d1TenantSettingsRepository = (sql: SqlClient): TenantSettingsRepository => ({
  async findByTenant(tenantId) {
    const row = await sql.first<TenantSettingsRow>(
      `SELECT id, name, contact_email, recording_retention_days, transcript_retention_days, ai_monthly_limit_yen
       FROM tenants WHERE id = ?`,
      [tenantId],
    );
    return row === null
      ? null
      : {
          tenantId: row.id,
          companyName: row.name,
          contactEmail: row.contact_email,
          recordingRetentionDays: row.recording_retention_days,
          transcriptRetentionDays: row.transcript_retention_days,
          aiMonthlyLimitYen: row.ai_monthly_limit_yen,
        };
  },
  async save(settings: TenantSettings) {
    await sql.run(
      'UPDATE tenants SET name = ?, contact_email = ?, recording_retention_days = ?, transcript_retention_days = ? WHERE id = ?',
      [
        settings.companyName,
        settings.contactEmail,
        settings.recordingRetentionDays,
        settings.transcriptRetentionDays,
        settings.tenantId,
      ],
    );
  },
  async sumAiCostMicroYen(tenantId, fromIso, toIso) {
    return sumStoredAiCostMicroYen(sql, tenantId, fromIso, toIso);
  },
});
