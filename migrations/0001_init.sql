-- Schema for every entity of the Stellar Dune Reply domain model.
-- Timestamps are UTC ISO-8601 strings. Enumerations are CHECK constraints.

CREATE TABLE tenants (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'suspended')),
  created_at TEXT NOT NULL
);

CREATE TABLE roles (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT REFERENCES tenants (id),
  kind TEXT NOT NULL CHECK (kind IN ('superAdmin', 'owner', 'custom')),
  name TEXT NOT NULL,
  CHECK ((kind = 'superAdmin') = (tenant_id IS NULL))
);
CREATE UNIQUE INDEX roles_fixed_per_tenant ON roles (tenant_id, kind) WHERE kind IN ('owner', 'superAdmin');
CREATE UNIQUE INDEX roles_name_per_tenant ON roles (tenant_id, name);

CREATE TABLE role_permissions (
  role_id TEXT NOT NULL REFERENCES roles (id),
  permission TEXT NOT NULL CHECK (permission IN (
    'InquiryHandling', 'CallRecordManagement', 'KnowledgeManagement',
    'UserOrganizationManagement', 'RoleManagement', 'ResponseSettings', 'AuditLogViewing')),
  PRIMARY KEY (role_id, permission)
);

CREATE TABLE organizations (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  parent_organization_id TEXT REFERENCES organizations (id),
  name TEXT NOT NULL,
  CHECK (parent_organization_id IS NULL OR parent_organization_id <> id)
);
CREATE INDEX organizations_tenant ON organizations (tenant_id);

CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT REFERENCES tenants (id),
  role_id TEXT NOT NULL REFERENCES roles (id),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'suspended'))
);
CREATE INDEX users_tenant ON users (tenant_id);

CREATE TABLE user_organizations (
  user_id TEXT NOT NULL REFERENCES users (id),
  organization_id TEXT NOT NULL REFERENCES organizations (id),
  PRIMARY KEY (user_id, organization_id)
);

CREATE TABLE user_viewable_organizations (
  user_id TEXT NOT NULL REFERENCES users (id),
  organization_id TEXT NOT NULL REFERENCES organizations (id),
  PRIMARY KEY (user_id, organization_id)
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE invitations (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  email TEXT NOT NULL,
  role_id TEXT NOT NULL REFERENCES roles (id),
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE directory_imports (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  kind TEXT NOT NULL CHECK (kind IN ('users', 'organizations')),
  status TEXT NOT NULL CHECK (status IN ('validated', 'applied', 'rejected')),
  row_count INTEGER NOT NULL CHECK (row_count >= 0),
  error_count INTEGER NOT NULL CHECK (error_count >= 0),
  created_by_user_id TEXT NOT NULL REFERENCES users (id),
  created_at TEXT NOT NULL
);

CREATE TABLE bot_profiles (
  tenant_id TEXT PRIMARY KEY NOT NULL REFERENCES tenants (id),
  bot_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  icon_storage_key TEXT,
  first_greeting TEXT NOT NULL
);

CREATE TABLE web_widgets (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  site_code TEXT NOT NULL UNIQUE,
  allowed_origins_json TEXT NOT NULL,
  accepting_state TEXT NOT NULL CHECK (accepting_state IN ('accepting', 'paused'))
);

CREATE TABLE phone_lines (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  phone_number TEXT UNIQUE,
  business_hours_json TEXT NOT NULL,
  out_of_hours_guidance TEXT NOT NULL,
  handoff_destination TEXT
);

CREATE TABLE knowledge_documents (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  organization_id TEXT REFERENCES organizations (id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  source_url TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
  updated_at TEXT NOT NULL
);

CREATE TABLE inquiries (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  organization_id TEXT REFERENCES organizations (id),
  channel TEXT NOT NULL CHECK (channel IN ('web', 'phone')),
  web_widget_id TEXT REFERENCES web_widgets (id),
  phone_line_id TEXT REFERENCES phone_lines (id),
  status TEXT NOT NULL CHECK (status IN ('open', 'answered', 'handoff', 'closed')),
  created_at TEXT NOT NULL,
  CHECK ((channel = 'web') = (web_widget_id IS NOT NULL)),
  CHECK ((channel = 'phone') = (phone_line_id IS NOT NULL))
);
CREATE INDEX inquiries_tenant ON inquiries (tenant_id);

CREATE TABLE inquiry_messages (
  id TEXT PRIMARY KEY NOT NULL,
  inquiry_id TEXT NOT NULL REFERENCES inquiries (id),
  sender TEXT NOT NULL CHECK (sender IN ('visitor', 'ai', 'staff')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE inquiry_calls (
  id TEXT PRIMARY KEY NOT NULL,
  inquiry_id TEXT NOT NULL UNIQUE REFERENCES inquiries (id),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  recording_consent INTEGER NOT NULL CHECK (recording_consent IN (0, 1)),
  transcript_consent INTEGER NOT NULL CHECK (transcript_consent IN (0, 1)),
  recording_storage_key TEXT
);

CREATE TABLE inquiry_call_transcript_segments (
  id TEXT PRIMARY KEY NOT NULL,
  inquiry_call_id TEXT NOT NULL REFERENCES inquiry_calls (id),
  start_offset_ms INTEGER NOT NULL CHECK (start_offset_ms >= 0),
  text TEXT NOT NULL
);

CREATE TABLE inquiry_handoffs (
  id TEXT PRIMARY KEY NOT NULL,
  inquiry_id TEXT NOT NULL UNIQUE REFERENCES inquiries (id),
  reason TEXT NOT NULL,
  contact_email TEXT,
  contact_phone TEXT,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'accepted', 'done'))
);

CREATE TABLE inquiry_message_knowledge_documents (
  inquiry_message_id TEXT NOT NULL REFERENCES inquiry_messages (id),
  knowledge_document_id TEXT NOT NULL REFERENCES knowledge_documents (id),
  PRIMARY KEY (inquiry_message_id, knowledge_document_id)
);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT REFERENCES tenants (id),
  actor_user_id TEXT REFERENCES users (id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  result TEXT NOT NULL CHECK (result IN ('success', 'failure')),
  occurred_at TEXT NOT NULL
);
CREATE INDEX audit_logs_tenant ON audit_logs (tenant_id, occurred_at);

-- The operation log is append-only: rows can be inserted but never changed or removed.
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;
CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;
CREATE TABLE sign_in_failures (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  client_address TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);
CREATE INDEX sign_in_failures_email ON sign_in_failures (email, occurred_at);

-- The mail outbox (D1OutboxMailPort): every mail the product would send is stored here; nothing is sent.
-- Shared by the users, inquiries and phone units, which must not create it again.
CREATE TABLE mail_outbox (
  id TEXT PRIMARY KEY NOT NULL,
  to_address TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('visitorReply', 'staffHandoffNotice', 'invitation')),
  created_at TEXT NOT NULL
);
