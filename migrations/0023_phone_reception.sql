ALTER TABLE phone_lines ADD COLUMN reception_mode TEXT NOT NULL DEFAULT 'answer_registered' CHECK (reception_mode IN ('listen_only', 'answer_registered'));
ALTER TABLE phone_lines ADD COLUMN recording_mode TEXT NOT NULL DEFAULT 'ask_consent' CHECK (recording_mode IN ('announce_recording', 'ask_consent'));
ALTER TABLE inquiry_calls ADD COLUMN caller_phone_number TEXT;

CREATE TABLE inquiry_call_receptions (
  inquiry_call_id TEXT PRIMARY KEY NOT NULL REFERENCES inquiry_calls (id),
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  purpose TEXT,
  company_name TEXT,
  person_name TEXT,
  callback_phone_number TEXT,
  captured_at TEXT NOT NULL
);
