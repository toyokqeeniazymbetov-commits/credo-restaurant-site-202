// Первоначальное наполнение. Идемпотентно: существующие записи НЕ перезаписываются,
// поэтому правки администратора не теряются при повторном запуске.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) { console.error("Не задан DATABASE_URL. См. .env.example"); process.exit(1); }

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db", "seed");
const load = async (f) => JSON.parse(await readFile(path.join(dir, f), "utf8"));
const [menu, packages, base] = await Promise.all([load("menu.json"), load("packages.json"), load("base.json")]);

const client = new pg.Client({ connectionString: url });
await client.connect();
const stats = { categories: 0, dishes: 0, halls: 0, packages: 0, zones: 0, galleries: 0, settings: 0 };
const inserted = (r) => r.rowCount ?? 0;

async function insertDish(categoryId, d) {
  const r = await client.query(
    `INSERT INTO dishes (seed_key, category_id, name, price_tzs, composition, status, sort_order, needs_review, review_note)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (seed_key) DO NOTHING`,
    [d.seed_key, categoryId, d.name, d.price, d.composition ?? null, d.status, d.sort_order,
     d.needs_review ?? false, d.review_note ?? null]);
  stats.dishes += inserted(r);
}

try {
  await client.query("BEGIN");

  for (const c of menu.categories) {
    stats.categories += inserted(await client.query(
      `INSERT INTO categories (slug, name, sort_order, status) VALUES ($1,$2,$3,$4) ON CONFLICT (slug) DO NOTHING`,
      [c.slug, c.name, c.sort_order, c.status]));
    const { rows } = await client.query("SELECT id FROM categories WHERE slug = $1", [c.slug]);
    for (const d of c.dishes) await insertDish(rows[0].id, d);
  }
  for (const d of menu.uncategorized_dishes) await insertDish(null, d);

  for (const h of packages.halls) {
    stats.halls += inserted(await client.query(
      `INSERT INTO event_halls (slug, name, capacity) VALUES ($1,$2,$3) ON CONFLICT (slug) DO NOTHING`,
      [h.slug, h.name, h.capacity]));
  }
  for (const p of packages.packages) {
    const hall = packages.halls.find((h) => h.kinds.includes(p.kind));
    stats.packages += inserted(await client.query(
      `INSERT INTO banquet_packages (kind, seed_key, name, subtitle, price_per_person_tzs, max_guests, hall_id, sections, internal_note, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,(SELECT id FROM event_halls WHERE slug=$7),$8::jsonb,$9,$10) ON CONFLICT (seed_key) DO NOTHING`,
      [p.kind, p.seed_key, p.name, p.subtitle, p.price_per_person_tzs, p.max_guests, hall.slug,
       JSON.stringify(p.sections), p.internal_note ?? null, p.sort_order]));
  }
  for (const z of base.zones) {
    stats.zones += inserted(await client.query(
      `INSERT INTO zones (kind, slug, name, sort_order) VALUES ($1,$2,$3,$4) ON CONFLICT (slug) DO NOTHING`,
      [z.kind, z.slug, z.name, z.sort_order]));
  }
  for (const g of base.galleries) {
    stats.galleries += inserted(await client.query(
      `INSERT INTO galleries (slug, name, sort_order) VALUES ($1,$2,$3) ON CONFLICT (slug) DO NOTHING`,
      [g.slug, g.name, g.sort_order]));
  }
  for (const [key, value] of Object.entries(base.settings)) {
    stats.settings += inserted(await client.query(
      `INSERT INTO site_settings (key, value) VALUES ($1,$2::jsonb) ON CONFLICT (key) DO NOTHING`,
      [key, JSON.stringify(value)]));
  }

  await client.query("COMMIT");
  const counts = await client.query(
    `SELECT (SELECT count(*) FROM categories) AS categories, (SELECT count(*) FROM dishes) AS dishes,
            (SELECT count(*) FROM dishes WHERE status='draft') AS drafts, (SELECT count(*) FROM banquet_packages) AS packages`);
  console.log("Добавлено в этот запуск:", stats);
  console.log("Всего в базе:", counts.rows[0]);
} catch (e) {
  await client.query("ROLLBACK");
  console.error("Ошибка seed:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
