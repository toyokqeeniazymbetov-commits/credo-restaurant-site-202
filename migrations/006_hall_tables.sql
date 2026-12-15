ALTER TABLE table_bookings
  ADD COLUMN hall_table_count integer
  CHECK (hall_table_count IS NULL OR hall_table_count > 0);

ALTER TABLE table_bookings
  DROP CONSTRAINT table_bookings_no_overlap;

ALTER TABLE table_bookings
  ADD CONSTRAINT table_bookings_no_overlap
  EXCLUDE USING gist (
    (COALESCE(booth_id, zone_id)) WITH =,
    (tstzrange(starts_at, ends_at, '[)')) WITH &&
  )
  WHERE (
    status IN ('pending', 'confirmed', 'blocked')
    AND hall_table_count IS NULL
  );

CREATE TABLE hall_settings (
  zone_id uuid PRIMARY KEY REFERENCES zones(id) ON DELETE RESTRICT,
  table_count integer NOT NULL DEFAULT 8 CHECK (table_count BETWEEN 1 AND 100),
  guests_per_table integer NOT NULL DEFAULT 5 CHECK (guests_per_table BETWEEN 1 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE hall_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE RESTRICT,
  table_number integer NOT NULL CHECK (table_number > 0),
  is_active boolean NOT NULL DEFAULT true,
  is_available boolean NOT NULL DEFAULT true,
  UNIQUE (zone_id, table_number)
);

CREATE TABLE table_booking_hall_tables (
  booking_id uuid NOT NULL REFERENCES table_bookings(id) ON DELETE CASCADE,
  hall_table_id uuid NOT NULL REFERENCES hall_tables(id) ON DELETE RESTRICT,
  PRIMARY KEY (booking_id, hall_table_id)
);

CREATE INDEX hall_tables_zone_idx
  ON hall_tables (zone_id, table_number);

CREATE INDEX booking_hall_tables_table_idx
  ON table_booking_hall_tables (hall_table_id);

INSERT INTO hall_settings (zone_id, table_count, guests_per_table)
SELECT id, 8, 5
FROM zones
WHERE slug = 'first-floor'
ON CONFLICT (zone_id) DO NOTHING;

INSERT INTO hall_tables (zone_id, table_number)
SELECT id, n
FROM zones
CROSS JOIN generate_series(1, 8) AS n
WHERE slug = 'first-floor'
ON CONFLICT (zone_id, table_number) DO NOTHING;
