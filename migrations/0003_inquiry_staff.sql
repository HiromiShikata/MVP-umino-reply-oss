ALTER TABLE inquiries ADD COLUMN assignee_user_id TEXT REFERENCES users (id);
CREATE INDEX inquiries_tenant_assignee ON inquiries (tenant_id, assignee_user_id);

CREATE TABLE inquiry_error_reports (
  id TEXT PRIMARY KEY NOT NULL,
  inquiry_message_id TEXT NOT NULL REFERENCES inquiry_messages(id),
  inquiry_id TEXT NOT NULL REFERENCES inquiries(id),
  reason TEXT NOT NULL,
  reported_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
