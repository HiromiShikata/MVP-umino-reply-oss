CREATE TABLE notification_destinations (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('email', 'slack', 'teams', 'google_chat')),
  name TEXT NOT NULL,
  email_address TEXT,
  webhook_url_encrypted TEXT,
  webhook_url_tail TEXT,
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'stopped')),
  created_at TEXT NOT NULL
);

CREATE TABLE notification_deliveries (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  inquiry_call_id TEXT NOT NULL REFERENCES inquiry_calls(id) ON DELETE CASCADE,
  destination_id TEXT NOT NULL REFERENCES notification_destinations(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'delivered', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  failure TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(inquiry_call_id, destination_id)
);

CREATE TABLE mail_outbox_next (
  id TEXT PRIMARY KEY NOT NULL,
  to_address TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('visitorReply', 'staffHandoffNotice', 'invitation', 'operatorError', 'callNotification')),
  created_at TEXT NOT NULL
);
INSERT INTO mail_outbox_next (id, to_address, subject, body, kind, created_at)
  SELECT id, to_address, subject, body, kind, created_at FROM mail_outbox;
DROP TABLE mail_outbox;
ALTER TABLE mail_outbox_next RENAME TO mail_outbox;
