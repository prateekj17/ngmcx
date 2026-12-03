-- FRR-04.1 proposal for a separately approved, physically isolated snapshot store.
-- Apply with a migration principal. Provision the single binding row explicitly.
-- The legacy snapshot archive and minute journal are outside this migration.
CREATE TABLE public.falcon_frr04_binding (
  singleton BOOLEAN PRIMARY KEY CHECK (singleton),
  source TEXT UNIQUE NOT NULL CHECK (source IN ('SYNTHETIC','UPSTOX_STAGING')),
  version TEXT NOT NULL CHECK (version = 'frr04.1')
);
CREATE TABLE public.falcon_frr04_snapshot (
  source TEXT NOT NULL REFERENCES public.falcon_frr04_binding(source),
  contract TEXT NOT NULL,
  capture TEXT NOT NULL CHECK (length(trim(capture)) > 0),
  available_ms BIGINT NOT NULL CHECK (available_ms > 0),
  receipt_ms BIGINT NOT NULL CHECK (receipt_ms >= available_ms),
  trade_event_ms BIGINT CHECK (trade_event_ms > 0 AND trade_event_ms <= available_ms),
  provider_ms BIGINT CHECK (provider_ms > 0 AND provider_ms <= receipt_ms),
  price_text TEXT CHECK (length(price_text) <= 96),
  PRIMARY KEY (source, contract, capture)
);
CREATE INDEX falcon_frr04_snapshot_cutoff
  ON public.falcon_frr04_snapshot (source, contract, receipt_ms);
