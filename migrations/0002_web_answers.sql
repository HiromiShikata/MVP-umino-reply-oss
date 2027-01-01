ALTER TABLE inquiries ADD COLUMN visitor_token_hash TEXT;

ALTER TABLE inquiry_handoffs ADD COLUMN contact_name TEXT;

CREATE TABLE answer_usage_records (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  inquiry_id TEXT NOT NULL REFERENCES inquiries (id),
  occurred_at TEXT NOT NULL,
  input_tokens INTEGER NOT NULL CHECK (input_tokens >= 0),
  output_tokens INTEGER NOT NULL CHECK (output_tokens >= 0),
  cost_micro_yen INTEGER NOT NULL CHECK (cost_micro_yen >= 0)
);
CREATE INDEX answer_usage_records_tenant_time ON answer_usage_records (tenant_id, occurred_at);

CREATE TABLE answer_spending_limits (
  tenant_id TEXT PRIMARY KEY NOT NULL REFERENCES tenants (id),
  monthly_limit_yen INTEGER NOT NULL CHECK (monthly_limit_yen >= 0)
);

CREATE TABLE visitor_requests (
  id TEXT PRIMARY KEY NOT NULL,
  source_key TEXT NOT NULL,
  requested_at TEXT NOT NULL
);
CREATE INDEX visitor_requests_source_time ON visitor_requests (source_key, requested_at);
