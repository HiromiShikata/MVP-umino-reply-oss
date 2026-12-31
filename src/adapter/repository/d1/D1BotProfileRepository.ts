import type { BotProfile } from '../../../domain/entity/bot-profile/BotProfile';
import type { BotProfileRepository } from '../../../domain/usecase/adapter-interface/repository/BotProfileRepository';
import type { SqlClient } from '../SqlClient';

interface BotProfileRow {
  tenant_id: string;
  bot_name: string;
  company_name: string;
  icon_data_url: string | null;
  accent_color: string;
  first_greeting: string;
}

const SELECT_COLUMNS = 'tenant_id, bot_name, company_name, icon_data_url, accent_color, first_greeting';

const toBotProfile = (row: BotProfileRow): BotProfile => ({
  tenantId: row.tenant_id,
  botName: row.bot_name,
  companyName: row.company_name,
  iconDataUrl: row.icon_data_url,
  accentColor: row.accent_color,
  firstGreeting: row.first_greeting,
});

export const d1BotProfileRepository = (sql: SqlClient): BotProfileRepository => ({
  async findByTenantId(tenantId) {
    const row = await sql.first<BotProfileRow>(`SELECT ${SELECT_COLUMNS} FROM bot_profiles WHERE tenant_id = ?`, [
      tenantId,
    ]);
    return row === null ? null : toBotProfile(row);
  },
  async findByTenant(tenantId) {
    const row = await sql.first<BotProfileRow>(`SELECT ${SELECT_COLUMNS} FROM bot_profiles WHERE tenant_id = ?`, [
      tenantId,
    ]);
    return row === null ? null : toBotProfile(row);
  },
  async save(profile) {
    await sql.run(
      `INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting, accent_color, icon_data_url)
       VALUES (?, ?, ?, NULL, ?, ?, ?)
       ON CONFLICT (tenant_id) DO UPDATE SET
         bot_name = excluded.bot_name,
         company_name = excluded.company_name,
         first_greeting = excluded.first_greeting,
         accent_color = excluded.accent_color,
         icon_data_url = excluded.icon_data_url`,
      [
        profile.tenantId,
        profile.botName,
        profile.companyName,
        profile.firstGreeting,
        profile.accentColor,
        profile.iconDataUrl,
      ],
    );
  },
});
