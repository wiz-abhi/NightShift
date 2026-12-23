CREATE TABLE IF NOT EXISTS retryledger_jobs (
  identity_digest BYTEA PRIMARY KEY,
  identity TEXT NOT NULL,
  intent TEXT NOT NULL,
  receipt TEXT NOT NULL
);
