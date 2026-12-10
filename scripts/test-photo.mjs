// Автономные тесты фотографий и запрета онлайн-заказа 18+ (без БД, Next и Vercel). Запуск: npm run test:photo
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (p) => path.join(root, "src", p);
const text = (p) => readFileSync(src(p), "utf8");
const imp = (p) => import(pathToFileURL(src(p)).href);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log("✓", name); };

const R = await imp("lib/photo-rules.ts");
const { isOrderable, ONLINE_ORDER_ALLOWED_SQL } = await imp("lib/orderable.ts");
const ID = "3f2b8c1e-5a7d-4e9a-8b1c-2d4f6a8c0e12";
const HOST = "https://abc123.public.blob.vercel-storage.com";

await test("файл: допустимые типы и размеры", () => {
  assert.equal(R.checkFile({ type: "image/jpeg", size: 1000 }), null);
  assert.equal(R.checkFile({ type: "image/png", size: 1000 }), null);
  assert.equal(R.checkFile({ type: "image/webp", size: 1000 }), null);
  for (const t of ["image/gif", "image/svg+xml", "application/pdf", "text/html", "", "image/heic"]) assert.ok(R.checkFile({ type: t, size: 1000 }), t);
  assert.ok(R.checkFile({ type: "image/jpeg", size: 0 }));
  assert.ok(R.checkFile({ type: "image/jpeg", size: R.MAX_ORIGINAL_BYTES + 1 }));
  assert.equal(R.checkFile({ type: "image/jpeg", size: R.MAX_ORIGINAL_BYTES }), null);
});
await test("содержимое: тип определяется по первым байтам, подделка отклоняется", () => {
  assert.equal(R.sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])), "image/jpeg");
  assert.equal(R.sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])), "image/png");
  assert.equal(R.sniffImage(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])), "image/webp");
  assert.equal(R.sniffImage(new TextEncoder().encode("<svg xmlns=")), null);
  assert.equal(R.sniffImage(new TextEncoder().encode("<?php echo 1;")), null);
  assert.equal(R.sniffImage(new TextEncoder().encode("GIF89a")), null);
  assert.equal(R.sniffImage(new Uint8Array(0)), null);
});
await test("путь загрузки: только dishes/<uuid>/ и categories/<uuid>/", () => {
  assert.ok(R.pathAllowed(`dishes/${ID}/photo.jpg`)); assert.ok(R.pathAllowed(`categories/${ID}/photo.jpg`));
  for (const bad of [`other/${ID}/a.jpg`, `dishes/${ID}/../x.jpg`, `dishes/${ID}/a/b.jpg`, `dishes/not-uuid/a.jpg`, `/dishes/${ID}/a.jpg`, `dishes/${ID}/`, `dishes/${ID}/a b.jpg`, "../../etc/passwd"])
    assert.ok(!R.pathAllowed(bad), bad);
  assert.equal(R.uploadPrefix("dish", ID), `dishes/${ID}/`); assert.equal(R.uploadPrefix("category", ID), `categories/${ID}/`);
});
await test("ссылка на файл: только наше хранилище Blob и нужная папка", () => {
  const p = R.uploadPrefix("dish", ID);
  assert.equal(R.blobPathFromUrl(`${HOST}/dishes/${ID}/photo-xYz.jpg`, p), `dishes/${ID}/photo-xYz.jpg`);
  for (const bad of ["http://abc.public.blob.vercel-storage.com/dishes/" + ID + "/a.jpg", "https://evil.com/dishes/" + ID + "/a.jpg",
    "https://abc.public.blob.vercel-storage.com.evil.com/dishes/" + ID + "/a.jpg", `${HOST}/categories/${ID}/a.jpg`,
    `${HOST}/dishes/${ID}/`, `${HOST}/dishes/${ID}/..%2F..%2Fx.jpg`, `https://user:pw@abc.public.blob.vercel-storage.com/dishes/${ID}/a.jpg`, "not a url", ""])
    assert.equal(R.blobPathFromUrl(bad, p), null, bad);
});
await test("правило заказа: нужны разрешение, наличие и цена", () => {
  assert.equal(isOrderable({ onlineAllowed: true, availability: "in_stock", price: 100 }), true);
  assert.equal(isOrderable({ onlineAllowed: false, availability: "in_stock", price: 100 }), false);
  assert.equal(isOrderable({ onlineAllowed: true, availability: "out_of_stock", price: 100 }), false);
  assert.equal(isOrderable({ onlineAllowed: true, availability: "in_stock", price: null }), false);
});
await test("запрет 18+: единое SQL-правило учитывает категорию, родителя и само блюдо", () => {
  for (const t of ["c.is_age_restricted", "d.is_age_restricted", "p.is_age_restricted", "c.allow_online_order", "p.allow_online_order"]) assert.ok(ONLINE_ORDER_ALLOWED_SQL.includes(t), t);
  assert.match(text("lib/menu.ts"), /ONLINE_ORDER_ALLOWED_SQL/);
});
await test("запрет 18+ в базе: признак не снимается, наследуется, блокирует заказ", () => {
  const sql = readFileSync(path.join(root, "migrations/004_age_restriction.sql"), "utf8");
  assert.match(sql, /ALTER TABLE categories ADD COLUMN is_age_restricted boolean NOT NULL DEFAULT false/);
  assert.match(sql, /ALTER TABLE dishes ADD COLUMN is_age_restricted boolean NOT NULL DEFAULT false/);
  assert.match(sql, /OLD\.is_age_restricted THEN\s+NEW\.is_age_restricted := true/g);
  assert.match(sql, /NEW\.is_age_restricted THEN\s+NEW\.allow_online_order := false/);
  assert.match(sql, /categories_age_cascade[\s\S]*UPDATE dishes SET is_age_restricted = true WHERE category_id = NEW\.id/);
  const order = sql.slice(sql.indexOf("forbid_restricted_order_item"));
  assert.match(order, /dish_id IS NULL[\s\S]*RAISE EXCEPTION/);
  for (const t of ["d.is_age_restricted", "c.is_age_restricted", "p.is_age_restricted", "allow_online_order = false"]) assert.ok(order.includes(t), t);
  assert.match(sql, /CREATE TRIGGER (categories_age_guard_trg|dishes_age_guard_trg)/g);
});
await test("запрет 18+ нельзя отключить из админ-панели", () => {
  for (const f of walk(src("")).filter((x) => /\.(ts|tsx)$/.test(x))) assert.ok(!/is_age_restricted\s*=\s*(false|\$)/.test(readFileSync(f, "utf8").replace(/is_age_restricted = \(is_age_restricted OR \$10\)/g, "")), f);
  const a = text("app/admin/(panel)/categories/actions.ts");
  assert.match(a, /Boolean\(existing\?\.is_age_restricted\) \|\| v\.age_restricted/); assert.match(a, /is_age_restricted = \(is_age_restricted OR \$10\)/);
  assert.match(text("app/admin/(panel)/categories/CategoryForm.tsx"), /name="age_restricted"[\s\S]*disabled=\{restricted\}/);
});
await test("загрузка: токен выдаётся только Owner/Admin, только для разрешённых путей, типов и размера", () => {
  const r = text("app/api/admin/photos/upload/route.ts");
  for (const t of ["getCurrentUser()", 'can(user.role, "content.manage")', "pathAllowed(pathname)", "allowedContentTypes", "maximumSizeInBytes: MAX_UPLOAD_BYTES", "origin"]) assert.ok(r.includes(t), t);
  assert.ok(r.indexOf("getCurrentUser()") < r.indexOf("allowedContentTypes"), "проверка прав до выдачи токена");
});
await test("действия с фото: проверка роли в каждом, проверка ссылки/типа/содержимого, очистка при отказе", () => {
  const code = text("lib/admin/photo-actions.ts");
  const fns = code.split(/export async function /).slice(1);
  assert.equal(fns.length, 5);
  for (const b of fns) assert.match(b, /await editor\(\)[\s\S]{0,40}if \(!user\)/, b.slice(0, 30));
  const reg = fns.find((b) => b.startsWith("registerPhotoAction"));
  for (const t of ["blobPathFromUrl(", "head(url)", "sniffImage(", "MAX_UPLOAD_BYTES", "l.max", "await del(url)"]) assert.ok(reg.includes(t), t);
});
await test("удаление фото не удаляет блюдо/категорию; файлы чистятся при удалении блюда и категории", () => {
  const del = text("lib/admin/photo-actions.ts").split(/export async function /).find((b) => b.startsWith("deletePhotoAction"));
  assert.ok(!/DELETE FROM (dishes|categories|booths|zones|galleries|banquet_packages)\b/.test(del)); assert.match(del, /deleteMediaIfUnused/);
  assert.match(text("app/admin/(panel)/menu/actions.ts"), /deleteMediaIfUnused\(media/);
  assert.match(text("app/admin/(panel)/categories/actions.ts"), /deleteMediaIfUnused\(\[outcome\.cover\]\)/);
  assert.match(text("lib/admin/media.ts"), /NOT EXISTS[\s\S]*gallery_images[\s\S]*package_images/);
});
await test("файлы хранятся в Vercel Blob, а не на сервере", () => {
  for (const f of walk(src("")).filter((x) => /\.(ts|tsx)$/.test(x))) assert.ok(!/node:fs|from "fs"|writeFile|createWriteStream/.test(readFileSync(f, "utf8")), path.relative(root, f));
  assert.match(text("components/admin/PhotoManager.tsx"), /from "@vercel\/blob\/client"/);
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")); assert.ok(pkg.dependencies["@vercel/blob"]);
  assert.match(readFileSync(path.join(root, ".env.example"), "utf8"), /BLOB_READ_WRITE_TOKEN=/);
});
await test("заглушка: фото не обязательно для публикации; страницы фото требуют права", () => {
  assert.ok(!/photo|image/i.test(text("lib/admin/parse.ts").replace(/image\/[a-z]+/g, "")), "парсер блюда не требует фото");
  assert.match(text("components/site/SmartImage.tsx"), /placeholder-tile/);
  assert.match(text("app/admin/(panel)/dish-photos/page.tsx"), /requirePermission\("content\.manage"\)/);
});
console.log(`\nПройдено тестов: ${n}`);
