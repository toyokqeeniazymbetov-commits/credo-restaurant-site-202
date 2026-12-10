// Автономные тесты авторизации и каркаса админки (без БД и Next). Запуск: npm run test:auth (Node 22+).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (p) => path.join(root, "src", p);
const text = (p) => readFileSync(src(p), "utf8");
const imp = (p) => import(pathToFileURL(src(p)).href);
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log("✓", name); };
const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = path.join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

const { can, isRole } = await imp("lib/auth/permissions.ts");
const { generateToken, hashToken } = await imp("lib/auth/tokens.ts");
const { validatePassword } = await imp("lib/auth/password-policy.ts");
const { decideThrottle, WINDOW_MINUTES } = await imp("lib/auth/throttle.ts");
const { safeNext } = await imp("lib/auth/redirect.ts");

// admin-nav импортирует по алиасу @/ — для теста копируем во временную папку с относительным импортом
const tmp = mkdtempSync(path.join(tmpdir(), "credo-"));
writeFileSync(path.join(tmp, "permissions.ts"), text("lib/auth/permissions.ts"));
writeFileSync(path.join(tmp, "admin-nav.ts"), text("lib/admin-nav.ts").replace('"@/lib/auth/permissions"', '"./permissions.ts"'));
const { ADMIN_SECTIONS, navForRole, hrefOf } = await import(pathToFileURL(path.join(tmp, "admin-nav.ts")).href);

await test("роли: Owner управляет учётками, Admin — нет, остальное у обоих", () => {
  assert.equal(can("owner", "users.manage"), true);
  assert.equal(can("admin", "users.manage"), false);
  for (const p of ["panel.access", "content.manage", "orders.manage", "bookings.manage"]) {
    assert.equal(can("owner", p), true); assert.equal(can("admin", p), true);
  }
});
await test("роли: неизвестная роль и отсутствие роли не имеют прав", () => {
  for (const r of [null, undefined, "superuser", "", "OWNER"]) assert.equal(can(r, "panel.access"), false);
  assert.equal(isRole("owner"), true); assert.equal(isRole("guest"), false);
});
await test("токены: случайные, длинные, в БД не хранится сам токен", () => {
  const a = generateToken(), b = generateToken();
  assert.notEqual(a, b); assert.ok(a.length >= 43);
  const h = hashToken(a, "s".repeat(32));
  assert.match(h, /^[0-9a-f]{64}$/); assert.notEqual(h, a);
  assert.equal(h, hashToken(a, "s".repeat(32)));
  assert.notEqual(h, hashToken(a, "t".repeat(32)));
});
await test("пароль: политика", () => {
  assert.ok(validatePassword("short"));
  assert.ok(validatePassword("aaaaaaaaaaaaaaaa"));
  assert.ok(validatePassword("qwertyuiop12"));
  assert.ok(validatePassword("x".repeat(80) + "abcde"));
  assert.ok(validatePassword("owner.credo-2026!", { email: "owner.credo@mail.kz" }));
  assert.equal(validatePassword("Tolko-Moi-Parol-91", { email: "a@b.kz" }), null);
});
await test("защита от подбора: порог по email и IP, время ожидания", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  const ago = (m) => new Date(now.getTime() - m * 60_000);
  assert.equal(decideThrottle({ emailFailures: 4, emailOldest: ago(5), ipFailures: 4, ipOldest: ago(5), now }).blocked, false);
  const e = decideThrottle({ emailFailures: 5, emailOldest: ago(10), ipFailures: 0, ipOldest: null, now });
  assert.equal(e.blocked, true); assert.equal(e.retryAfterMinutes, WINDOW_MINUTES - 10);
  assert.equal(decideThrottle({ emailFailures: 0, emailOldest: null, ipFailures: 20, ipOldest: ago(1), now }).blocked, true);
});
await test("redirect после входа: только внутренние пути /admin", () => {
  assert.equal(safeNext("/admin/users"), "/admin/users");
  assert.equal(safeNext("/admin"), "/admin");
  for (const bad of ["//evil.com", "https://evil.com", "/admin/../etc", "/administrator", "/admin?x=1", "/admin\\evil", "javascript:alert(1)", "", null, undefined, "/other"])
    assert.equal(safeNext(bad), "/admin", String(bad));
});
await test("боковое меню: все разделы ТЗ присутствуют (пункты 4–6 объединены в «Меню и блюда»)", () => {
  const labels = ADMIN_SECTIONS.map((s) => s.label);
  for (const l of ["Dashboard", "Меню и блюда", "Категории", "Фотографии блюд", "Заказы", "История заказов", "Бронирование кабинок", "Первый этаж",
    "Второй этаж", "Балкон", "Банкетные предложения", "Садақа", "Галереи", "Календарь занятости", "Контакты", "WhatsApp", "Telegram",
    "Рабочее время", "Настройки сайта", "Дизайн и оформление", "Логотип и фирменный стиль", "Управление администраторами"])
    assert.ok(labels.includes(l), l);
  assert.equal(new Set(ADMIN_SECTIONS.map((s) => s.slug)).size, ADMIN_SECTIONS.length);
});
await test("неготовые разделы помечены «В разработке» и имеют этап; готовые имеют страницу", () => {
  for (const s of ADMIN_SECTIONS) {
    if (s.status === "soon") assert.ok(s.stage && s.about, s.slug);
    else assert.ok(existsSync(src(`app/admin/(panel)/${s.slug ? s.slug + "/" : ""}page.tsx`)), `нет страницы: ${s.slug}`);
  }
  assert.equal(ADMIN_SECTIONS.filter((s) => s.status === "soon").length, 0, "все разделы реализованы");
});
await test("меню по ролям: Admin не видит управление администраторами, Owner видит", () => {
  const flat = (r) => navForRole(r).flatMap((g) => g.items.map((i) => i.href));
  assert.ok(!flat("admin").includes("/admin/users")); assert.ok(flat("owner").includes("/admin/users"));
  assert.equal(flat("admin").length, flat("owner").length - 1);
  assert.equal(hrefOf({ slug: "" }), "/admin");
});
await test("каждая админ-страница проверяет сессию/роль на сервере", () => {
  const pages = walk(src("app/admin/(panel)")).filter((f) => f.endsWith("page.tsx"));
  assert.ok(pages.length >= 4);
  for (const f of pages) assert.match(readFileSync(f, "utf8"), /require(User|Permission)\(/, path.relative(root, f));
  assert.match(text("app/admin/(panel)/users/page.tsx"), /requirePermission\("users\.manage"\)/);
});
await test("каждое действие управления учётками проверяет роль Owner на сервере", () => {
  for (const f of ["app/admin/(panel)/users/actions.ts", "app/admin/(panel)/account/actions.ts"]) {
    const code = text(f);
    const fns = code.split(/export async function /).slice(1);
    assert.ok(fns.length > 0);
    for (const body of fns) assert.match(body, /await owner\(\)|actionUser\(/, body.slice(0, 40));
  }
  const ua = text("app/admin/(panel)/users/actions.ts");
  assert.match(ua, /owner\(\)[\s\S]*actionUser\("users\.manage"\)/);
  assert.ok((ua.match(/role = 'admin'/g) ?? []).length >= 3, "удаление/отключение/сброс пароля затрагивают только admin");
});
await test("нет публичной регистрации и создания владельцев через сайт", () => {
  const files = walk(src("")).filter((f) => /\.(ts|tsx)$/.test(f));
  assert.ok(!files.some((f) => /register|signup|sign-up/i.test(path.relative(root, f))));
  const inserts = files.filter((f) => /INSERT INTO users/.test(readFileSync(f, "utf8")));
  assert.deepEqual(inserts.map((f) => path.relative(root, f)), ["src/app/admin/(panel)/users/actions.ts"]);
  assert.ok(/VALUES \(\$1,\$2,\$3,'admin'\)/.test(text("app/admin/(panel)/users/actions.ts")));
});
await test("cookie сессии: httpOnly, sameSite, secure в production; middleware и вход настроены", () => {
  const s = text("lib/auth/session.ts");
  assert.match(s, /httpOnly: true/); assert.match(s, /sameSite: "lax"/); assert.match(s, /secure: process\.env\.NODE_ENV === "production"/);
  assert.match(text("lib/auth/constants.ts"), /__Host-credo_session/);
  assert.match(text("middleware.ts"), /matcher: \["\/admin\/:path\*"\]/);
  assert.match(text("lib/auth/actions.ts"), /safeNext\(next\)/);
});
await test("секреты не публикуются в клиентский код", () => {
  for (const f of walk(src("")).filter((x) => /\.(ts|tsx)$/.test(x)))
    assert.ok(!/NEXT_PUBLIC_(SESSION|TELEGRAM|DATABASE|BLOB)/.test(readFileSync(f, "utf8")), f);
  assert.ok(!/password_hash/.test(text("lib/admin-nav.ts")));
});
console.log(`\nПройдено тестов: ${n}`);
