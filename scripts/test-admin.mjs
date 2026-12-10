// Автономные тесты управления меню (без БД и Next). Запуск: npm run test:admin (Node 22+).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (p) => path.join(root, "src", p);
const text = (p) => readFileSync(src(p), "utf8");
const imp = (p) => import(pathToFileURL(src(p)).href);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log("✓", name); };

const { slugify, uniqueSlug } = await imp("lib/slug.ts");
const { isRestrictedName } = await imp("lib/restricted.ts");
const { flashMessage } = await imp("lib/admin/flash.ts");
const tmp = mkdtempSync(path.join(tmpdir(), "credo-admin-"));
writeFileSync(path.join(tmp, "util.ts"), text("lib/admin/util.ts"));
writeFileSync(path.join(tmp, "parse.ts"), text("lib/admin/parse.ts").replace('"./util"', '"./util.ts"'));
const { parseDish, parseCategory, parsePrice } = await import(pathToFileURL(path.join(tmp, "parse.ts")).href);
const { reorderIds, diffFields, isUuid, formToRecord } = await import(pathToFileURL(path.join(tmp, "util.ts")).href);

const CAT = "3f2b8c1e-5a7d-4e9a-8b1c-2d4f6a8c0e12";

await test("slug: русские и казахские названия", () => {
  assert.equal(slugify("Алкомаркет"), "alkomarket");
  assert.equal(slugify("Детское меню"), "detskoe-menyu");
  assert.equal(slugify("Бизнес-ланчи"), "biznes-lanchi");
  assert.equal(slugify("Қазақша тағамдар"), "kazaksha-tagamdar");
  assert.equal(slugify("№1 !!!"), "1"); assert.equal(slugify("   "), "category");
  assert.equal(uniqueSlug("zavtraki", ["zavtraki", "zavtraki-2"]), "zavtraki-3");
  assert.equal(uniqueSlug("new", []), "new");
});
await test("алкоголь: категории определяются как ограниченные, обычные — нет", () => {
  for (const x of ["Алкомаркет", "Вино и коньяк", "Алкогольные напитки", "Пиво", "Пивные закуски", "Cold beer", "Виски"]) assert.ok(isRestrictedName(x), x);
  for (const x of ["Виноградный сок", "Завтраки", "Детское меню", "Горячие напитки", "Прохладительные напитки", "Ромашковый чай", "Пицца", null, ""]) assert.ok(!isRestrictedName(x), String(x));
});
await test("все 13 исходных категорий меню НЕ считаются алкогольными", () => {
  const menu = JSON.parse(readFileSync(path.join(root, "db/seed/menu.json"), "utf8"));
  for (const c of menu.categories) assert.ok(!isRestrictedName(c.name), c.name);
});
await test("цена: пробелы и ₸ допустимы, дроби и текст — нет", () => {
  assert.equal(parsePrice("1 220 ₸"), 1220); assert.equal(parsePrice("500"), 500); assert.equal(parsePrice(""), null); assert.equal(parsePrice(undefined), null);
  for (const bad of ["12.5", "abc", "-5", "1,5", "123456789"]) assert.equal(parsePrice(bad), "invalid", bad);
});
await test("блюдо: черновик без цены и категории сохраняется", () => {
  const r = parseDish({ name: "  Рыбный сет " }, "draft");
  assert.ok(r.ok); assert.equal(r.value.name, "Рыбный сет"); assert.equal(r.value.status, "draft"); assert.equal(r.value.price_tzs, null); assert.equal(r.value.category_id, null);
});
await test("блюдо: публикация требует цену, категорию и снятой отметки проверки", () => {
  let r = parseDish({ name: "X", category_id: CAT }, "publish");
  assert.ok(!r.ok && r.fields.price);
  r = parseDish({ name: "X", price: "100" }, "publish");
  assert.ok(!r.ok && r.fields.category_id);
  r = parseDish({ name: "X", price: "100", category_id: CAT, needs_review: "on" }, "publish");
  assert.ok(!r.ok && r.fields.needs_review);
  r = parseDish({ name: "X", price: "100", category_id: CAT }, "publish");
  assert.ok(r.ok && r.value.status === "published" && r.value.price_tzs === 100);
  r = parseDish({ name: "X", price: "", category_id: CAT, status: "published" }, "save");
  assert.ok(!r.ok && r.fields.price, "статус «Опубликовано» через выпадающий список тоже проверяется");
});
await test("блюдо: валидация полей и нормализация", () => {
  assert.ok(!parseDish({ name: "" }, "save").ok);
  assert.ok(!parseDish({ name: "a".repeat(151) }, "save").ok);
  assert.ok(!parseDish({ name: "X", price: "1.5" }, "save").ok);
  assert.ok(!parseDish({ name: "X", category_id: "not-a-uuid" }, "save").ok);
  assert.ok(!parseDish({ name: "X", stock_qty: "-1" }, "save").ok);
  const r = parseDish({ name: "X", composition: " а \n\n б\r\n", status: "bogus", availability: "bogus", is_popular: "on", review_note: "note" }, "save");
  assert.ok(r.ok); assert.equal(r.value.composition, "а\nб"); assert.equal(r.value.status, "draft");
  assert.equal(r.value.availability, "in_stock"); assert.equal(r.value.is_popular, true); assert.equal(r.value.is_new, false);
  assert.equal(r.value.review_note, null, "заметка очищается, если проверка не требуется");
});
await test("категория: валидация и статусы", () => {
  assert.ok(!parseCategory({ name: " " }, "save").ok);
  const r = parseCategory({ name: "Завтраки", status: "published", allow_online_order: "on", parent_id: CAT }, "save");
  assert.ok(r.ok && r.value.status === "published" && r.value.allow_online_order && r.value.parent_id === CAT && r.value.sort_order === null);
  assert.equal(parseCategory({ name: "Н" }, "publish").value.status, "published");
  assert.equal(parseCategory({ name: "Н", status: "published" }, "draft").value.status, "draft");
  assert.ok(!parseCategory({ name: "Н", parent_id: "x" }, "save").ok);
});
await test("порядок: сдвиг вверх/вниз и границы", () => {
  assert.deepEqual(reorderIds(["a", "b", "c"], "b", "up"), ["b", "a", "c"]);
  assert.deepEqual(reorderIds(["a", "b", "c"], "b", "down"), ["a", "c", "b"]);
  assert.deepEqual(reorderIds(["a", "b", "c"], "a", "up"), ["a", "b", "c"]);
  assert.deepEqual(reorderIds(["a", "b", "c"], "c", "down"), ["a", "b", "c"]);
  assert.deepEqual(reorderIds(["a"], "zzz", "up"), ["a"]);
});
await test("журнал изменений: фиксирует старую и новую цену", () => {
  const d = diffFields({ name: "A", price_tzs: 500, status: "draft" }, { name: "A", price_tzs: 600, status: "draft" }, ["name", "price_tzs", "status"]);
  assert.deepEqual(d, { price_tzs: { from: 500, to: 600 } });
});
await test("uuid и форма", () => {
  assert.ok(isUuid(CAT)); assert.ok(!isUuid("1; DROP TABLE dishes")); assert.ok(!isUuid(null));
  const fd = new FormData(); fd.set("a", "1"); fd.set("b", "2");
  assert.deepEqual(formToRecord(fd), { a: "1", b: "2" });
});
await test("сообщения об успехе и ошибках", () => {
  assert.match(flashMessage("created")[0], /сохранено/);
  assert.equal(flashMessage("e_move_target")[1], false);
  assert.match(flashMessage("bulk", "3", "2")[0], /Изменено позиций: 3.*Пропущено: 2/);
  assert.equal(flashMessage("zzz"), null); assert.equal(flashMessage(undefined), null);
});

// ── Структурные проверки безопасности и целостности ──
await test("каждое действие меню и категорий проверяет роль на сервере", () => {
  for (const f of ["app/admin/(panel)/menu/actions.ts", "app/admin/(panel)/categories/actions.ts"]) {
    const fns = text(f).split(/export async function /).slice(1);
    assert.ok(fns.length >= 3, f);
    for (const body of fns) assert.match(body, /await editor\(\)/, `${f}: ${body.slice(0, 30)}`);
    assert.match(text(f), /actionUser\("content\.manage"\)/);
  }
});
await test("каждая страница меню, категорий и предпросмотра требует content.manage", () => {
  const pages = walk(src("app/admin/(panel)")).filter((f) => /[\\/](menu|categories|preview)[\\/].*page\.tsx$/.test(f));
  assert.ok(pages.length >= 9, String(pages.length));
  for (const f of pages) assert.match(readFileSync(f, "utf8"), /requirePermission\("content\.manage"\)/, path.relative(root, f));
});
await test("удаление категории: блюда обязательно перемещаются, всё в транзакции", () => {
  const a = text("app/admin/(panel)/categories/actions.ts");
  assert.match(a, /withTransaction/); assert.match(a, /n > 0[\s\S]*e_move_target/);
  assert.match(a, /UPDATE dishes SET category_id = \$2 WHERE category_id = \$1[\s\S]*DELETE FROM categories/);
  assert.match(text("app/admin/(panel)/categories/[id]/delete/page.tsx"), /name="move_to" required/);
});
await test("старые заказы хранят названия и цены; удаление блюда их не затрагивает", () => {
  const sql = readFileSync(path.join(root, "migrations/001_init.sql"), "utf8");
  const items = sql.match(/CREATE TABLE order_items \(([\s\S]*?)\n\);/)[1];
  assert.match(items, /dish_name text NOT NULL/); assert.match(items, /unit_price_tzs integer NOT NULL/);
  assert.match(items, /dish_id uuid REFERENCES dishes\(id\) ON DELETE SET NULL/);
  assert.match(sql, /category_id uuid REFERENCES categories\(id\) ON DELETE RESTRICT/);
  assert.match(sql, /CONSTRAINT dishes_publish_requires_data CHECK/);
});
await test("публично видны только опубликованные; служебные поля не отдаются", () => {
  const m = text("lib/menu.ts");
  assert.match(m, /d\.status = 'published' AND c\.status = 'published'/);
  assert.ok(!/needs_review|review_note|seed_key/.test(m.replace(/Служебные поля[^\n]*\n/, "")));
});
await test("категории и блюда не зашиты в код сайта", () => {
  for (const f of walk(src("")).filter((x) => /\.(ts|tsx)$/.test(x)))
    assert.ok(!/Хлеб и выпечка|Кәуаптар|Прохладительные/.test(readFileSync(f, "utf8")), path.relative(root, f));
});
await test("миграции 002+ не изменяют существующие блюда и категории", () => {
  for (const f of readdirSync(path.join(root, "migrations")).filter((x) => x > "001_init.sql" && x.endsWith(".sql")))
    assert.ok(!/(UPDATE|DELETE FROM|INSERT INTO)\s+(dishes|categories)\b/i.test(readFileSync(path.join(root, "migrations", f), "utf8").replace(/UPDATE (categories|dishes) SET is_age_restricted = true/g, "")), f);
});
await test("параметры фильтров из адресной строки проверяются по белому списку", () => {
  const d = text("lib/admin/menu-db.ts");
  assert.match(d, /isUuid\(f\.category\)/); assert.match(d, /SORTS\[f\.sort/);
  assert.ok(!/\$\{f\.(q|category|status|availability|flag)/.test(d), "нет подстановки пользовательских строк в SQL");
});
console.log(`\nПройдено тестов: ${n}`);
