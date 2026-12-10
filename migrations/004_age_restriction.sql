-- Защищённый признак «возрастное ограничение / алкоголь». Онлайн-заказ таких товаров запрещён на уровне базы данных.
-- Признак можно включить из админ-панели, но НЕЛЬЗЯ снять: триггеры возвращают его обратно.
ALTER TABLE categories ADD COLUMN is_age_restricted boolean NOT NULL DEFAULT false;
ALTER TABLE dishes ADD COLUMN is_age_restricted boolean NOT NULL DEFAULT false;

-- Категория: признак «залипающий», наследуется подкатегориями, отключает онлайн-заказ
CREATE OR REPLACE FUNCTION categories_age_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.is_age_restricted THEN
    NEW.is_age_restricted := true;
  END IF;
  IF NEW.parent_id IS NOT NULL AND EXISTS (SELECT 1 FROM categories p WHERE p.id = NEW.parent_id AND p.is_age_restricted) THEN
    NEW.is_age_restricted := true;
  END IF;
  IF NEW.is_age_restricted THEN
    NEW.allow_online_order := false;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER categories_age_guard_trg BEFORE INSERT OR UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION categories_age_guard();

-- Когда категория становится ограниченной, признак ставится её подкатегориям и всем блюдам
CREATE OR REPLACE FUNCTION categories_age_cascade() RETURNS trigger AS $$
BEGIN
  IF NEW.is_age_restricted AND (TG_OP = 'INSERT' OR NOT OLD.is_age_restricted) THEN
    UPDATE categories SET is_age_restricted = true WHERE parent_id = NEW.id AND NOT is_age_restricted;
    UPDATE dishes SET is_age_restricted = true WHERE category_id = NEW.id AND NOT is_age_restricted;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER categories_age_cascade_trg AFTER INSERT OR UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION categories_age_cascade();

-- Блюдо: признак залипает; блюдо, попавшее в ограниченную категорию, получает его навсегда
-- (перемещение блюда в другую категорию признак не снимает)
CREATE OR REPLACE FUNCTION dishes_age_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.is_age_restricted THEN
    NEW.is_age_restricted := true;
  END IF;
  IF NEW.category_id IS NOT NULL AND EXISTS (SELECT 1 FROM categories c WHERE c.id = NEW.category_id AND c.is_age_restricted) THEN
    NEW.is_age_restricted := true;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER dishes_age_guard_trg BEFORE INSERT OR UPDATE ON dishes
  FOR EACH ROW EXECUTE FUNCTION dishes_age_guard();

-- Заказ: позиция без блюда, из ограниченной категории или ограниченное блюдо не сохраняются.
-- Это последняя линия защиты: заказ не будет создан, а значит сообщение WhatsApp по нему не формируется.
CREATE OR REPLACE FUNCTION forbid_restricted_order_item() RETURNS trigger AS $$
BEGIN
  IF NEW.dish_id IS NULL THEN
    RAISE EXCEPTION 'Order item must reference a dish';
  END IF;
  IF EXISTS (
    SELECT 1 FROM dishes d
    LEFT JOIN categories c ON c.id = d.category_id
    LEFT JOIN categories p ON p.id = c.parent_id
    WHERE d.id = NEW.dish_id
      AND (d.is_age_restricted OR c.is_age_restricted OR p.is_age_restricted OR c.allow_online_order = false OR p.allow_online_order = false)
  ) THEN
    RAISE EXCEPTION 'Dish % is not available for online ordering', NEW.dish_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Признак у уже существующих категорий по названию (только новая колонка; названия, цены и составы не затрагиваются)
UPDATE categories SET is_age_restricted = true
WHERE lower(name) ~ '(алког|алкомаркет|спиртн|виск|водк|коньяк|шампан|ликер|текил|настойк|alcohol|wine|beer|vodka|whisk|liquor)'
   OR lower(name) ~ '(^|[^а-яёa-z])(пив[а-яё]*|вин[оа]|вине|вином|вин|ром|джин)([^а-яёa-z]|$)';
