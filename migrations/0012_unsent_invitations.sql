CREATE TABLE unsent_invitations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  email TEXT NOT NULL UNIQUE,
  role_id TEXT NOT NULL REFERENCES roles(id),
  created_at TEXT NOT NULL,
  sent_at TEXT
);

ALTER TABLE invitations ADD COLUMN unsent_invitation_id TEXT;
