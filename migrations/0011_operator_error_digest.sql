CREATE TABLE operator_error_digest (
  kind TEXT NOT NULL,
  utc_day TEXT NOT NULL,
  count INTEGER NOT NULL CHECK (count > 0),
  error_name TEXT NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0 CHECK (sent IN (0, 1)),
  PRIMARY KEY (kind, utc_day)
);
