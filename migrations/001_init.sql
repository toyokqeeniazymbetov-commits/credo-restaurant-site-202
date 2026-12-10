-- CREDO RESTAURANT: начальная схема (PostgreSQL 15+, Neon)
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ───────── Пользователи и сессии (только роли owner / admin) ─────────
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'admin')),
  is_active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email));

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  user_agent text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- ───────── Медиафайлы (метаданные; файлы лежат в Vercel Blob) ─────────
CREATE TABLE media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL,
  pathname text,
  content_type text,
  size_bytes bigint,
  width int,
  height int,
  alt text,
  uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ───────── Категории (динамические, с подкатегориями) ─────────
CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES categories(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  name_alt text,
  description text,
  icon text,
  cover_media_id uuid REFERENCES media(id) ON DELETE SET NULL,
  sort_order int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'hidden')),
  -- false = только информационный раздел, блюда нельзя добавить в корзину (напр. «Алкомаркет»)
  allow_online_order boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT categories_not_own_parent CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE UNIQUE INDEX categories_sibling_name_uq
  ON categories ((COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)), lower(name));
CREATE INDEX categories_parent_idx ON categories (parent_id);
CREATE INDEX categories_sort_idx ON categories (sort_order);

-- ───────── Блюда ─────────
CREATE TABLE dishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- RESTRICT: категорию с блюдами нельзя удалить, пока блюда не перемещены
  category_id uuid REFERENCES categories(id) ON DELETE RESTRICT,
  name text NOT NULL,
  name_alt text,
  price_tzs integer CHECK (price_tzs IS NULL OR price_tzs >= 0),
  description text,
  composition text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'hidden')),
  availability text NOT NULL DEFAULT 'in_stock' CHECK (availability IN ('in_stock', 'out_of_stock')),
  stock_qty integer CHECK (stock_qty IS NULL OR stock_qty >= 0),
  is_popular boolean NOT NULL DEFAULT false,
  is_new boolean NOT NULL DEFAULT false,
  sort_order int NOT NULL DEFAULT 0,
  needs_review boolean NOT NULL DEFAULT false,
  review_note text,
  seed_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- опубликовать можно только блюдо с категорией и ценой
  CONSTRAINT dishes_publish_requires_data CHECK (status <> 'published' OR (category_id IS NOT NULL AND price_tzs IS NOT NULL))
);
CREATE UNIQUE INDEX dishes_category_name_uq ON dishes (category_id, lower(name)) WHERE category_id IS NOT NULL;
CREATE INDEX dishes_category_idx ON dishes (category_id, sort_order);
CREATE INDEX dishes_status_idx ON dishes (status);

CREATE TABLE dish_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dish_id uuid NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  sort_order int NOT NULL DEFAULT 0,
  is_main boolean NOT NULL DEFAULT false,
  UNIQUE (dish_id, media_id)
);
CREATE UNIQUE INDEX dish_images_one_main_uq ON dish_images (dish_id) WHERE is_main;

-- ───────── Заказы (со снимком названий и цен) ─────────
CREATE SEQUENCE order_number_seq START 1001;

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE DEFAULT ('CR-' || nextval('order_number_seq')::text),
  service_type text NOT NULL CHECK (service_type IN ('delivery', 'pickup', 'dine_in')),
  status text NOT NULL DEFAULT 'awaiting_confirmation' CHECK (status IN
    ('new', 'awaiting_confirmation', 'accepted', 'preparing', 'ready', 'handed_over', 'delivering', 'completed', 'cancelled')),
  customer_name text NOT NULL,
  phone text NOT NULL,
  address text,
  floor_label text,
  zone_label text,
  comment text,
  subtotal_tzs integer NOT NULL CHECK (subtotal_tzs >= 0),
  total_tzs integer NOT NULL CHECK (total_tzs >= 0),
  idempotency_key text UNIQUE,
  whatsapp_opened_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_delivery_needs_address CHECK (service_type <> 'delivery' OR length(btrim(COALESCE(address, ''))) > 0)
);
CREATE INDEX orders_created_idx ON orders (created_at DESC);
CREATE INDEX orders_status_idx ON orders (status);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  -- SET NULL: удаление блюда из каталога не ломает историю заказов
  dish_id uuid REFERENCES dishes(id) ON DELETE SET NULL,
  dish_name text NOT NULL,
  unit_price_tzs integer NOT NULL CHECK (unit_price_tzs >= 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  line_total_tzs integer GENERATED ALWAYS AS (unit_price_tzs * quantity) STORED
);
CREATE INDEX order_items_order_idx ON order_items (order_id);

CREATE OR REPLACE FUNCTION forbid_restricted_order_item() RETURNS trigger AS $$
BEGIN
  IF NEW.dish_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM dishes d JOIN categories c ON c.id = d.category_id
    WHERE d.id = NEW.dish_id AND c.allow_online_order = false
  ) THEN
    RAISE EXCEPTION 'Dish % is in a category that is not available for online ordering', NEW.dish_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER order_items_restricted_guard BEFORE INSERT ON order_items
  FOR EACH ROW EXECUTE FUNCTION forbid_restricted_order_item();

CREATE TABLE order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_history_order_idx ON order_status_history (order_id);

-- ───────── Этажи, балкон, кабинки ─────────
CREATE TABLE zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('first_floor', 'second_floor', 'balcony')),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  capacity integer CHECK (capacity IS NULL OR capacity > 0),
  is_available boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  layout jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE booths (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE RESTRICT,
  number text,
  name text NOT NULL,
  description text,
  capacity integer NOT NULL CHECK (capacity > 0),
  is_active boolean NOT NULL DEFAULT true,
  is_available boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  layout jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booths_zone_idx ON booths (zone_id, sort_order);

CREATE TABLE zone_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  caption text,
  sort_order int NOT NULL DEFAULT 0
);

CREATE TABLE booth_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booth_id uuid NOT NULL REFERENCES booths(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  caption text,
  sort_order int NOT NULL DEFAULT 0
);

-- Бронирование кабинки или всей зоны (балкон). Статус 'blocked' = закрытие администратором.
-- Защита от двойного бронирования обеспечивается самой базой (EXCLUDE), в том числе при параллельных запросах.
CREATE TABLE table_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL REFERENCES zones(id) ON DELETE RESTRICT,
  booth_id uuid REFERENCES booths(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  guests integer CHECK (guests IS NULL OR guests > 0),
  customer_name text,
  phone text,
  comment text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN
    ('pending', 'confirmed', 'rejected', 'cancelled', 'completed', 'blocked')),
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT table_bookings_time_order CHECK (ends_at > starts_at),
  CONSTRAINT table_bookings_customer_required CHECK
    (status = 'blocked' OR (customer_name IS NOT NULL AND phone IS NOT NULL AND guests IS NOT NULL)),
  CONSTRAINT table_bookings_no_overlap EXCLUDE USING gist (
    (COALESCE(booth_id, zone_id)) WITH =,
    (tstzrange(starts_at, ends_at, '[)')) WITH &&
  ) WHERE (status IN ('pending', 'confirmed', 'blocked'))
);
CREATE INDEX table_bookings_starts_idx ON table_bookings (starts_at);

-- ───────── Банкеты и садақа ─────────
CREATE TABLE event_halls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  capacity integer CHECK (capacity IS NULL OR capacity > 0),
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE banquet_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('banquet', 'sadaqa')),
  seed_key text UNIQUE,
  name text NOT NULL,
  subtitle text,
  price_per_person_tzs integer NOT NULL CHECK (price_per_person_tzs > 0),
  max_guests integer NOT NULL CHECK (max_guests > 0),
  hall_id uuid REFERENCES event_halls(id) ON DELETE SET NULL,
  -- [{ "key": "...", "title": "...", "note": "...", "items": ["..."] }]
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  internal_note text,
  sort_order int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE package_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES banquet_packages(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'general' CHECK (kind IN ('general', 'hall', 'serving', 'table_layout')),
  caption text,
  sort_order int NOT NULL DEFAULT 0
);

CREATE TABLE event_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hall_id uuid NOT NULL REFERENCES event_halls(id) ON DELETE RESTRICT,
  package_id uuid REFERENCES banquet_packages(id) ON DELETE SET NULL,
  kind text CHECK (kind IN ('banquet', 'sadaqa')),
  package_name text,
  event_type text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  guests integer,
  max_guests integer,
  price_per_person_tzs integer,
  estimated_total_tzs integer,
  customer_name text,
  phone text,
  comment text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN
    ('pending', 'confirmed', 'rejected', 'cancelled', 'completed', 'blocked')),
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT event_bookings_time_order CHECK (ends_at > starts_at),
  CONSTRAINT event_bookings_required CHECK (
    status = 'blocked' OR (
      kind IS NOT NULL AND customer_name IS NOT NULL AND phone IS NOT NULL
      AND guests IS NOT NULL AND max_guests IS NOT NULL AND guests BETWEEN 1 AND max_guests
      AND price_per_person_tzs IS NOT NULL AND estimated_total_tzs IS NOT NULL
    )
  ),
  CONSTRAINT event_bookings_no_overlap EXCLUDE USING gist (
    hall_id WITH =,
    (tstzrange(starts_at, ends_at, '[)')) WITH &&
  ) WHERE (status IN ('pending', 'confirmed', 'blocked'))
);
CREATE INDEX event_bookings_starts_idx ON event_bookings (starts_at);

-- ───────── Галереи ─────────
CREATE TABLE galleries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  sort_order int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE gallery_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  caption text,
  description text,
  sort_order int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gallery_images_gallery_idx ON gallery_images (gallery_id, sort_order);

-- ───────── Настройки сайта, время работы ─────────
CREATE TABLE site_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE working_hours (
  day_of_week smallint PRIMARY KEY CHECK (day_of_week BETWEEN 0 AND 6), -- 0 = воскресенье
  opens_at time,
  closes_at time,
  is_closed boolean NOT NULL DEFAULT false
);

CREATE TABLE schedule_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  on_date date NOT NULL UNIQUE,
  is_closed boolean NOT NULL DEFAULT true,
  opens_at time,
  closes_at time,
  note text
);

-- ───────── Служебные таблицы ─────────
CREATE TABLE notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  ref_type text,
  ref_id uuid,
  channel text NOT NULL DEFAULT 'telegram',
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

-- ───────── Триггеры updated_at ─────────
CREATE TRIGGER users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER categories_updated BEFORE UPDATE ON categories FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER dishes_updated BEFORE UPDATE ON dishes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER orders_updated BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER zones_updated BEFORE UPDATE ON zones FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER booths_updated BEFORE UPDATE ON booths FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER table_bookings_updated BEFORE UPDATE ON table_bookings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER event_halls_updated BEFORE UPDATE ON event_halls FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER banquet_packages_updated BEFORE UPDATE ON banquet_packages FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER event_bookings_updated BEFORE UPDATE ON event_bookings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER galleries_updated BEFORE UPDATE ON galleries FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER site_settings_updated BEFORE UPDATE ON site_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
