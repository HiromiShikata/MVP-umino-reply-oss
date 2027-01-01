
ALTER TABLE tenants ADD COLUMN contact_email TEXT;
ALTER TABLE tenants ADD COLUMN recording_retention_days INTEGER NOT NULL DEFAULT 90
  CHECK (recording_retention_days BETWEEN 1 AND 3650);
ALTER TABLE tenants ADD COLUMN transcript_retention_days INTEGER NOT NULL DEFAULT 365
  CHECK (transcript_retention_days BETWEEN 1 AND 3650);
ALTER TABLE tenants ADD COLUMN ai_monthly_limit_yen INTEGER NOT NULL DEFAULT 10000
  CHECK (ai_monthly_limit_yen >= 0);

ALTER TABLE bot_profiles ADD COLUMN accent_color TEXT NOT NULL DEFAULT '#2F5E9E'
  CHECK (length(accent_color) = 7 AND substr(accent_color, 1, 1) = '#');
ALTER TABLE bot_profiles ADD COLUMN icon_data_url TEXT;

ALTER TABLE phone_lines ADD COLUMN greeting_text TEXT NOT NULL DEFAULT '';
ALTER TABLE phone_lines ADD COLUMN recording_consent_text TEXT NOT NULL DEFAULT '';
ALTER TABLE phone_lines ADD COLUMN transcript_consent_text TEXT NOT NULL DEFAULT '';

CREATE TABLE ai_usage_records (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  inquiry_id TEXT REFERENCES inquiries (id),
  occurred_at TEXT NOT NULL,
  cost_micro_yen INTEGER NOT NULL CHECK (cost_micro_yen >= 0)
);
CREATE INDEX ai_usage_records_tenant_time ON ai_usage_records (tenant_id, occurred_at);
