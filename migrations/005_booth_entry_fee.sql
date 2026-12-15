ALTER TABLE booths ADD COLUMN IF NOT EXISTS entry_fee_tzs integer NOT NULL DEFAULT 10000 CHECK (entry_fee_tzs >= 0);
