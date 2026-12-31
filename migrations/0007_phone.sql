
ALTER TABLE inquiry_calls ADD COLUMN consent_withdrawn_at TEXT;

ALTER TABLE inquiry_call_transcript_segments ADD COLUMN speaker TEXT CHECK (speaker IN ('visitor', 'ai'));
ALTER TABLE inquiry_call_transcript_segments ADD COLUMN occurred_at TEXT;

CREATE TABLE inquiry_call_consents (
  id TEXT PRIMARY KEY NOT NULL,
  inquiry_call_id TEXT NOT NULL REFERENCES inquiry_calls (id),
  consent_type TEXT NOT NULL CHECK (consent_type IN ('recording', 'transcript')),
  granted INTEGER NOT NULL CHECK (granted IN (0, 1)),
  occurred_at TEXT NOT NULL
);
