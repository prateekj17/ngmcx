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
