const quote = (value: string): string => `'${value.replaceAll("'", "''")}'`;

export const tenantSettingsSeedStatements = (tenantId: string): string[] => [
  `INSERT OR IGNORE INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting, accent_color, icon_data_url) VALUES (${quote(tenantId)}, 'Stellar Dune Reply', '株式会社星砂ラボ', NULL, 'ご用件をお聞かせください。', '#2F5E9E', NULL);`,
  `INSERT OR IGNORE INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES ('widget-sample-kobo', ${quote(tenantId)}, 'sample-kobo', '["https://sample-kobo.example.com"]', 'accepting');`,
  `INSERT OR IGNORE INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination, greeting_text, recording_consent_text, transcript_consent_text) VALUES ('phone-sample-kobo', ${quote(tenantId)}, NULL, '{"start":"10:00","end":"18:00"}', '', NULL, 'お電話ありがとうございます。株式会社星砂ラボです。', '通話内容を録音してもよろしいでしょうか。', '通話内容を文字にして対応に利用してもよろしいでしょうか。');`,
];
