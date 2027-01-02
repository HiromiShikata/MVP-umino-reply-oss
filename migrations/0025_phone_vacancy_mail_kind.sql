CREATE TABLE mail_outbox_next (
  id TEXT PRIMARY KEY NOT NULL,
  to_address TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('visitorReply', 'staffHandoffNotice', 'invitation', 'operatorError', 'phoneNumberVacancy')),
  created_at TEXT NOT NULL
);
INSERT INTO mail_outbox_next (id, to_address, subject, body, kind, created_at)
  SELECT id, to_address, subject, body, kind, created_at FROM mail_outbox;
DROP TABLE mail_outbox;
ALTER TABLE mail_outbox_next RENAME TO mail_outbox;
