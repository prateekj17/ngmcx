CREATE TABLE IF NOT EXISTS falcon_stage_candle (
  contract TEXT NOT NULL, start_utc BIGINT NOT NULL, revision INTEGER NOT NULL,
  observed BIGINT NOT NULL, o TEXT NOT NULL, h TEXT NOT NULL, l TEXT NOT NULL,
  c TEXT NOT NULL, volume BIGINT NOT NULL CHECK (volume >= 0),
  PRIMARY KEY (contract, start_utc, revision)
);
CREATE TABLE IF NOT EXISTS falcon_stage_oi (
  contract TEXT NOT NULL, observed_utc BIGINT NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY (contract, observed_utc, value)
);
CREATE TABLE IF NOT EXISTS falcon_frr_snapshot (
  contract TEXT NOT NULL, content_hash TEXT NOT NULL, received_utc BIGINT NOT NULL,
  provider_ms BIGINT, packet TEXT NOT NULL, PRIMARY KEY (contract, content_hash)
);
CREATE INDEX IF NOT EXISTS falcon_frr_snapshot_asof
  ON falcon_frr_snapshot (contract, received_utc);
CREATE TABLE IF NOT EXISTS falcon_frr02_minute (
  source TEXT NOT NULL CHECK (source IN ('SYNTHETIC','UPSTOX_STAGING')),
  contract TEXT NOT NULL,
  session_ist TEXT NOT NULL,
  event_ms BIGINT NOT NULL CHECK (event_ms % 60000 = 0),
  available_ms BIGINT NOT NULL,
  receipt_ms BIGINT NOT NULL,
  revision_order BIGINT CHECK (revision_order >= 0),
  capture TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  payload TEXT NOT NULL,
  CHECK (event_ms + 60000 <= available_ms AND available_ms <= receipt_ms),
  PRIMARY KEY (source,contract,event_ms,capture)
);
CREATE INDEX IF NOT EXISTS falcon_frr02_cutoff
  ON falcon_frr02_minute (source,contract,event_ms,receipt_ms);
