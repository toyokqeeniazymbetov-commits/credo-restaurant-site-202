// Автономные тесты бронирований, банкетов, настроек, Telegram и галерей (без БД и Next). Запуск: npm run test:venue
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (p) => path.join(root, "src", p);
const text = (p) => readFileSync(src(p), "utf8");
const walk = (d) => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log("✓", name); };

// Модули с алиасами @/ копируются во временную папку с относительными импортами
const tmp = mkdtempSync(path.join(tmpdir(), "credo-venue-"));
const put = (name, rel, rewrite = (s) => s) => writeFileSync(path.join(tmp, name), rewrite(text(rel)));
put("orders-parse.ts", "lib/orders/parse.ts");
put("time.ts", "lib/bookings/time.ts");
put("sections.ts", "lib/events/sections.ts");
put("bparse.ts", "lib/bookings/parse.ts", (s) => s.replace('"@/lib/orders/parse"', '"./orders-parse.ts"').replace('"@/lib/bookings/time"', '"./time.ts"'));
put("vparse.ts", "lib/admin/venue-parse.ts", (s) => s.replace('"@/lib/events/sections"', '"./sections.ts"').replace('"@/lib/bookings/time"', '"./time.ts"'));
const load = (f) => import(pathToFileURL(path.join(tmp, f)).href);
const T = await load("time.ts"), B = await load("bparse.ts"), V = await load("vparse.ts"), SEC = await load("sections.ts");
const S = await import(pathToFileURL(src("lib/admin/settings-parse.ts")).href);
const BS = await import(pathToFileURL(src("lib/bookings/status.ts")).href);
const BW = await import(pathToFileURL(src("lib/bookings/whatsapp.ts")).href);
const NT = await import(pathToFileURL(src("lib/notify-text.ts")).href);
const PK = await import(pathToFileURL(src("lib/photo-rules.ts")).href);

const Z = "3f2b8c1e-5a7d-4e9a-8b1c-2d4f6a8c0e12", KEY = "5f2b8c1e-5a7d-4e9a-8b1c-2d4f6a8c0e14";
const tb = { zoneId: Z, date: "2030-05-10", time: "19:00", durationMin: 120, guests: 4, name: "Айдос", phone: "87771580631", idempotencyKey: KEY };

await test("время: диапазон по Алматы (UTC+5), границы и отказ на некорректных данных", () => {
  const r = T.toRange("2030-05-10", "19:00", 120);
  assert.equal(r.startsAt, "2030-05-10T14:00:00.000Z"); assert.equal(r.endsAt, "2030-05-10T16:00:00.000Z");
  for (const bad of [["2030-02-30", "19:00", 60], ["2030-05-10", "25:00", 60], ["10.05.2030", "19:00", 60], ["2030-05-10", "19:00", 10], ["2030-05-10", "19:00", 99999], ["", "", 60]])
    assert.equal(T.toRange(...bad), null, bad.join());
  assert.equal(T.almatyDate("2030-05-10T20:00:00Z"), "2030-05-11");
});
await test("время: прошедшие и слишком далёкие даты отклоняются", () => {
  const now = new Date("2030-05-01T10:00:00Z");
  assert.ok(T.windowError("2030-04-30T10:00:00Z", now)); assert.equal(T.windowError("2030-05-02T10:00:00Z", now), null);
  assert.ok(T.windowError("2031-05-02T10:00:00Z", now)); assert.equal(T.windowError("2031-05-02T10:00:00Z", now, 730), null);
});
await test("бронь кабинки: проверка полей, телефон, длительность, ловушка", () => {
  const ok = B.parseTableBooking(tb); assert.ok(ok.ok); assert.equal(ok.value.phone, "+77771580631"); assert.equal(ok.value.boothId, null); assert.equal(ok.value.startsAt, "2030-05-10T14:00:00.000Z");
  for (const bad of [{ guests: 0 }, { guests: 500 }, { phone: "1" }, { name: " " }, { zoneId: "x" }, { boothId: "x" }, { date: "" }, { idempotencyKey: "z" }, { website: "spam" }, { durationMin: 5 }])
    assert.ok(!B.parseTableBooking({ ...tb, ...bad }).ok, JSON.stringify(bad));
  assert.equal(B.parseTableBooking({ ...tb, boothId: KEY }).value.boothId, KEY);
  const hall = B.parseTableBooking({ ...tb, hallTableIds: [Z, KEY] });
  assert.ok(hall.ok); assert.deepEqual(hall.value.hallTableIds, [Z, KEY]);
  for (const bad of [{ hallTableIds: [Z, Z] }, { hallTableIds: ["bad"] }, { hallTableIds: "not-array" }, { hallTableIds: [Z], boothId: KEY }]) assert.ok(!B.parseTableBooking({ ...tb, ...bad }).ok, JSON.stringify(bad));
});
await test("заявка на банкет/садақа: количество гостей и поля", () => {
  const ev = { packageId: Z, date: "2030-05-10", time: "17:00", guests: 80, name: "А", phone: "+77771580631", idempotencyKey: KEY };
  const r = B.parseEventBooking(ev); assert.ok(r.ok); assert.equal(r.value.durationMin, 240); assert.equal(r.value.eventType, null);
  assert.ok(!B.parseEventBooking({ ...ev, guests: 0 }).ok); assert.ok(!B.parseEventBooking({ ...ev, packageId: "x" }).ok); assert.ok(!B.parseEventBooking({ ...ev, comment: "я".repeat(501) }).ok);
});
await test("статусы бронирований: честные тексты и переходы", () => {
  assert.deepEqual(BS.bookingNext("pending"), ["confirmed", "rejected", "cancelled"]); assert.deepEqual(BS.bookingNext("confirmed"), ["completed", "cancelled"]);
  for (const s of ["rejected", "cancelled", "completed", "blocked"]) assert.deepEqual(BS.bookingNext(s), []);
  assert.match(BS.bookingClientText("pending"), /ещё не подтвердил/); assert.ok(!/подтвердил бронирование/.test(BS.bookingClientText("pending")));
  assert.equal(BS.bookingClientText("confirmed"), "Ресторан подтвердил бронирование.");
  assert.equal(BS.shortId("3f2b8c1e-5a7d-4e9a-8b1c-2d4f6a8c0e12"), "3F2B8C1E");
});
await test("WhatsApp: сообщения о бронировании и заявке содержат данные и статус ожидания", () => {
  const t = BW.buildTableMessage({ code: "3F2B8C1E", name: "Айдос", phone: "+7", zone: "Второй этаж", booth: "Кабинка 3", when: "10.05.2030, 19:00–21:00", guests: 4, comment: "Дет. стул" });
  for (const x of ["3F2B8C1E", "Второй этаж, Кабинка 3", "19:00–21:00", "Гостей: 4", "ожидает подтверждения", "Дет. стул"]) assert.ok(t.includes(x), x);
  const e = BW.buildEventMessage({ code: "A1", kind: "sadaqa", name: "А", phone: "+7", packageName: "Садақа", pricePerPerson: 5500, when: "w", guests: 100, total: 550000 });
  assert.ok(e.includes("550 000 ₸") && e.includes("5 500 ₸ на человека") && e.includes("садақа")); assert.ok(!/подтвержд[её]н /.test(e));
});
await test("Telegram: тексты уведомлений для заказа, брони, банкета и отмен", () => {
  const o = NT.orderText({ orderNumber: "CR-1", name: "А", phone: "+7", service: "delivery", address: "Адрес", items: [{ name: "Самса", qty: 2 }], total: 1000, comment: "к" });
  for (const x of ["Новый заказ CR-1", "Самса × 2", "1 000 ₸", "Адрес", "Комментарий"]) assert.ok(o.includes(x), x);
  assert.ok(NT.orderText({ orderNumber: "CR-1", name: "А", phone: "+7", service: "pickup", items: [], total: 0 }, "cancelled").includes("отменён"));
  assert.ok(NT.tableBookingText({ code: "X", name: "А", phone: "+7", zone: "Балкон", when: "w", guests: 2 }).includes("Бронирование X"));
  assert.ok(NT.eventText({ code: "X", kind: "banquet", name: "А", phone: "+7", packageName: "Банкет", when: "w", guests: 10, total: 85000 }).includes("банкет"));
});
await test("Telegram: токен только из окружения, не логируется, ошибка не ломает заказ", () => {
  const t = text("lib/telegram.ts");
  assert.match(t, /process\.env\.TELEGRAM_BOT_TOKEN/); assert.match(t, /process\.env\.TELEGRAM_CHAT_ID/);
  assert.ok(!/console\.(log|error)\([^)]*token/i.test(t)); assert.match(t, /AbortController/); assert.match(t, /Promise<\{ ok: boolean; skipped\?: boolean \}>/);
  for (const f of walk(src("")).filter((x) => /\.(ts|tsx)$/.test(x))) assert.ok(!/NEXT_PUBLIC_TELEGRAM/.test(readFileSync(f, "utf8")), f);
  for (const [f, tag] of [["lib/orders/actions.ts", "order"], ["lib/bookings/actions.ts", "table_booking"], ["lib/bookings/actions.ts", "banquet"], ["lib/admin/venue-actions.ts", "table_booking_cancelled"], ["app/admin/(panel)/orders/actions.ts", "order_cancelled"]])
    assert.ok(text(f).includes(`notify("${tag}`) || text(f).includes(`"${tag}"`), `${f}:${tag}`);
});
await test("состав банкетов: текст ↔ структура, ошибки понятны", () => {
  const sections = [{ key: "a", title: "Салаты", note: "3 вида на выбор", items: ["Цезарь с курицей", "Нежный"] }, { key: "b", title: "Чай", items: ["Чай"] }];
  const back = SEC.parseSections(SEC.sectionsToText(sections));
  assert.ok(back.ok); assert.deepEqual(back.sections.map(({ title, note, items }) => ({ title, note, items })), sections.map(({ title, note, items }) => ({ title, note, items })));
  assert.ok(!SEC.parseSections("- пункт без раздела").ok); assert.ok(!SEC.parseSections("## \n- x").ok); assert.ok(!SEC.parseSections("просто текст").ok);
});
await test("состав из seed: все 5 предложений проходят цикл текст → структура без потерь", () => {
  const pk = JSON.parse(readFileSync(path.join(root, "db/seed/packages.json"), "utf8")).packages;
  assert.equal(pk.length, 5);
  for (const p of pk) {
    const r = SEC.parseSections(SEC.sectionsToText(p.sections)); assert.ok(r.ok, p.seed_key);
    assert.deepEqual(r.sections.map((s) => [s.title, s.note ?? null, s.items]), p.sections.map((s) => [s.title, s.note ?? null, s.items]), p.seed_key);
  }
});
await test("настройки: WhatsApp, контакты, часы, исключения", () => {
  assert.equal(S.parseWhatsappNumber("+8700-597-60-64"), "+77005976064"); assert.equal(S.parseWhatsappNumber("+7 700 597 60 64"), "+77005976064"); assert.equal(S.parseWhatsappNumber("123"), null);
  assert.ok(!S.parseWhatsapp({ whatsapp_number: "abc" }).ok);
  const c = S.parseContacts({ phone: "+7 777 158 06 31", address: "Валиханова, 9", map_url: "https://2gis.kz/x", instagram_url: "", social_links: "Telegram | https://t.me/credo\n\n", contact_text: "" });
  assert.ok(c.ok && c.value.social_links.length === 1 && c.value.instagram_url === null);
  for (const bad of [{ map_url: "javascript:alert(1)" }, { instagram_url: "http://insecure" }, { social_links: "без ссылки" }, { phone: "12" }]) assert.ok(!S.parseContacts(bad).ok, JSON.stringify(bad));
  const hours = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].flatMap((d) => [[`open_${d}`, "10:00"], [`close_${d}`, "23:00"]]));
  assert.ok(S.parseHours({ ...hours, restaurant_open: "on" }).ok); assert.ok(!S.parseHours({ ...hours, open_2: "" }).ok); assert.ok(S.parseHours({ ...hours, open_2: "", close_2: "", closed_2: "on" }).ok);
  assert.ok(S.parseException({ date: "2030-01-01", closed: "on" }).ok); assert.ok(!S.parseException({ date: "2030-02-31", closed: "on" }).ok); assert.ok(!S.parseException({ date: "2030-01-01" }).ok);
  assert.ok(!S.parseGeneral({ restaurant_name: "" }).ok); assert.ok(S.parseHero({ hero_title: "Заголовок" }).ok);
});
await test("кабинки, зоны, закрытие времени, предложения, галереи: проверка форм", () => {
  assert.ok(V.parseBooth({ name: "К1", capacity: "8", is_active: "on" }).ok);
  assert.equal(V.parseBooth({ name: "К1", capacity: "8" }).value.entry_fee_tzs, 10000);
  assert.equal(V.parseBooth({ name: "К1", capacity: "8", entry_fee_tzs: "12000" }).value.entry_fee_tzs, 12000);
  assert.ok(!V.parseBooth({ name: "К1", capacity: "8", entry_fee_tzs: "-1" }).ok); assert.ok(!V.parseBooth({ name: "К1", capacity: "0" }).ok); assert.ok(!V.parseBooth({ name: "", capacity: "4" }).ok);
  assert.ok(V.parseZone({ capacity: "30" }).ok); assert.ok(!V.parseZone({ capacity: "-5" }).ok);
  assert.deepEqual((({ value }) => [value.table_count, value.guests_per_table])(V.parseZone({ table_count: "8", guests_per_table: "5" })), [8, 5]);
  assert.ok(!V.parseZone({ table_count: "0", guests_per_table: "5" }).ok);
  assert.ok(!V.parseZone({ table_count: "8", guests_per_table: "101" }).ok);
  assert.ok(V.parseBlock({ target: Z, date: "2030-05-10", time: "10:00", durationMin: "1440" }).ok, "закрытие на сутки"); assert.ok(V.parseBlock({ target: Z, date: "2030-05-10", time: "10:00", durationMin: "720" }).ok); assert.ok(V.parseBlock({ boothId: Z, date: "2030-05-10", time: "10:00", durationMin: "60" }).ok);
  assert.ok(!V.parseBlock({ date: "2030-05-10", time: "10:00", durationMin: "60" }).ok);
  const pk = V.parsePackage({ name: "Банкет", price: "8 500".replace(" ", ""), max_guests: "96", sections: "## Чай\n- Чай", status: "published" }); assert.ok(pk.ok && pk.value.price === 8500 && pk.value.sections.length === 1);
  assert.ok(!V.parsePackage({ name: "Б", price: "abc", max_guests: "96", sections: "" }).ok); assert.ok(!V.parsePackage({ name: "Б", price: "1", max_guests: "96", sections: "мусор" }).ok);
  assert.ok(V.parseGallery({ name: "Интерьер" }).ok); assert.ok(!V.parseGallery({ name: "" }).ok);
});
await test("защита от двойного бронирования: EXCLUDE в базе, обработка 23P01 в коде, лимиты гостей", () => {
  const sql = readFileSync(path.join(root, "migrations/001_init.sql"), "utf8");
  assert.match(sql, /table_bookings_no_overlap EXCLUDE USING gist[\s\S]*COALESCE\(booth_id, zone_id\)[\s\S]*&&[\s\S]*status IN \('pending', 'confirmed', 'blocked'\)/);
  assert.match(sql, /event_bookings_no_overlap EXCLUDE USING gist[\s\S]*hall_id WITH =/);
  assert.match(sql, /guests BETWEEN 1 AND max_guests/);
  const d = text("lib/bookings/db.ts");
  assert.equal((d.match(/=== "23P01"/g) ?? []).length, 2); assert.match(d, /ON CONFLICT \(idempotency_key\) DO NOTHING/g);
  assert.match(d, /i\.guests > p\.max_guests/); assert.match(d, /p\.price_per_person_tzs \* i\.guests/);
  assert.match(d, /Вместимость/);
  const admin = text("lib/admin/venue-actions.ts");
  assert.match(admin, /Если у зоны есть кабинки, закрытие всей зоны должно занять каждую кабинку/);
  assert.match(admin, /for \(const booth of booths\)[\s\S]*booth\.id/);
  assert.match(admin, /await withTransaction\(async \(c\)/);
  assert.match(admin, /SELECT status FROM \$\{table\} WHERE id = \$1 FOR UPDATE/, "смена статуса блокирует строку от параллельного изменения");
  assert.match(admin, /if \(changed !== "saved"\) go\(back, \{ m: changed \}\)/, "конфликт статуса не отображается как успешное сохранение");
});
await test("лимиты ТЗ в данных: банкет до 96, садақа до 180, цены 8 500 / 10 000 / 11 000 и 5 000 / 5 500", () => {
  const pk = JSON.parse(readFileSync(path.join(root, "db/seed/packages.json"), "utf8")).packages;
  assert.deepEqual(pk.filter((p) => p.kind === "banquet").map((p) => [p.price_per_person_tzs, p.max_guests]), [[8500, 96], [10000, 96], [11000, 96]]);
  assert.deepEqual(pk.filter((p) => p.kind === "sadaqa").map((p) => [p.price_per_person_tzs, p.max_guests]), [[5000, 180], [5500, 180]]);
});
await test("администрирование: каждое действие проверяет роль; страницы требуют права", () => {
  for (const f of ["lib/admin/venue-actions.ts", "lib/admin/settings-actions.ts"]) {
    const fns = text(f).split(/export async function /).slice(1); assert.ok(fns.length >= 5, f);
    for (const b of fns) assert.match(b, /await (venue|content|editor)\(\)/, `${f}: ${b.slice(0, 30)}`);
  }
  const pages = walk(src("app/admin/(panel)")).filter((f) => /[\\/](first-floor|second-floor|balcony|bookings|calendar|banquets|sadaqa|packages|booths|galleries|telegram|contacts|whatsapp|settings|hours|design|brand)[\\/].*page\.tsx$/.test(f));
  assert.ok(pages.length >= 16, String(pages.length));
  for (const f of pages) { const s = readFileSync(f, "utf8"); assert.ok(/requirePermission\(/.test(s) || /(ZoneAdmin|PackageList)/.test(s), path.relative(root, f)); }
  for (const f of ["components/admin/ZoneAdmin.tsx", "components/admin/PackageList.tsx"]) assert.match(text(f), /requirePermission\("bookings\.manage"\)/);
});
await test("фото: загрузка для кабинок, залов, банкетов, галерей и изображений сайта; пути и ссылки проверяются", () => {
  const ID = Z;
  for (const [k, p] of [["zone", "zones"], ["booth", "booths"], ["package", "packages"], ["gallery", "galleries"], ["dish", "dishes"], ["category", "categories"]]) {
    assert.equal(PK.uploadPrefix(k, ID), `${p}/${ID}/`); assert.ok(PK.pathAllowed(`${p}/${ID}/photo.jpg`), p);
  }
  for (const k of ["hero", "logo-light", "logo-dark", "favicon"]) assert.ok(PK.pathAllowed(`site/${k}/photo.jpg`), k);
  for (const bad of ["site/evil/photo.jpg", "site/hero/../x.jpg", `zones/${ID}/a/b.jpg`, "other/x/y.jpg", `booths/bad-id/a.jpg`]) assert.ok(!PK.pathAllowed(bad), bad);
  assert.equal(PK.blobPathFromUrl("https://s.public.blob.vercel-storage.com/site/hero/p-abc.jpg", "site/hero/"), "site/hero/p-abc.jpg");
  assert.equal(PK.blobPathFromUrl("https://evil.com/site/hero/p.jpg", "site/hero/"), null);
});
await test("публичные страницы: бронирование, заявки, галерея; защита от двойной отправки и честные статусы", () => {
  for (const f of ["components/booking/BookingForm.tsx", "components/booking/EventForm.tsx"]) { const s = text(f); assert.match(s, /sending\.current/); assert.match(s, /idempotencyKey: key/); assert.match(s, /disabled=\{pending/); }
  assert.match(text("app/(site)/booking/[id]/page.tsx"), /bookingClientText\(/); assert.match(text("app/(site)/events/[id]/page.tsx"), /bookingClientText\(/);
  assert.match(text("app/(site)/booking/[id]/page.tsx"), /не означает, что ресторан подтвердил/);
  assert.match(text("components/booking/EventForm.tsx"), /hallBusyAction/); assert.match(text("components/booking/EventForm.tsx"), /max_guests/);
  assert.match(text("components/site/GalleryView.tsx"), /ArrowRight/);
});
await test("кнопки главной ведут на реальные страницы (/booking, /events, /menu, /gallery)", () => {
  assert.match(text("components/site/Hero.tsx"), /href="\/booking"/); assert.match(text("components/site/PackageCards.tsx"), /\/events\?package=/);
  const nav = text("lib/nav.ts"); for (const h of ["/menu", "/booking", "/gallery"]) assert.ok(nav.includes(h), h);
  for (const r of ["booking/page.tsx", "events/page.tsx", "gallery/page.tsx", "menu/page.tsx", "cart/page.tsx"]) assert.ok(statSync(src(`app/(site)/${r}`)).isFile(), r);
});
console.log(`\nПройдено тестов: ${n}`);
