CREATE TABLE phone_number_pool (
  id TEXT PRIMARY KEY NOT NULL,
  phone_number TEXT NOT NULL UNIQUE,
  provider_number_id TEXT NOT NULL,
  assignable_from TEXT NOT NULL,
  registered_at TEXT NOT NULL
);

CREATE TABLE phone_number_assignments (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  phone_number TEXT NOT NULL,
  phone_line_id TEXT NOT NULL REFERENCES phone_lines (id),
  consent_user_id TEXT NOT NULL,
  consented_at TEXT NOT NULL,
  consent_text_version TEXT NOT NULL,
  assigned_at TEXT NOT NULL,
  released_at TEXT,
  cooldown_until TEXT
);

CREATE UNIQUE INDEX phone_number_assignments_one_active_per_tenant
  ON phone_number_assignments (tenant_id) WHERE released_at IS NULL;

CREATE INDEX phone_number_assignments_by_number ON phone_number_assignments (phone_number);
