// Автономные тесты корзины и заказов (без БД и Next). Запуск: npm run test:orders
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

const P = await imp("lib/orders/parse.ts");
const { priceOrder, problemText } = await imp("lib/orders/pricing.ts");
const S = await imp("lib/orders/status.ts");
const { buildWhatsappMessage } = await imp("lib/orders/whatsapp.ts");
const C = await imp("lib/cart-logic.ts");
const { whatsappDigits } = await imp("lib/contact.ts").catch(() => ({}));

const A = "3f2b8c1e-5a7d-4e9a-8b1c-2d4f6a8c0e12", B = "4a3b8c1e-5a7d-4e9a-8b1c-2d4f6a8c0e13", KEY = "5f2b8c1e-5a7d-4e9a-8b1c-2d4f6a8c0e14";
const base = { items: [{ id: A, qty: 2 }], service: "pickup", name: " Айдос ", phone: "8 777 158 06 31", idempotencyKey: KEY };
const dish = (o = {}) => ({ id: A, name: "Бешбармак", price_tzs: 25000, availability: "in_stock", visible: true, online_ok: true, ...o });

await test("телефон: нормализация", () => {
  assert.equal(P.normalizePhone("8 777 158 06 31"), "+77771580631"); assert.equal(P.normalizePhone("+7 (777) 158-06-31"), "+77771580631");
  assert.equal(P.normalizePhone("7771580631"), "+77771580631"); assert.equal(P.normalizePhone("+380501234567"), "+380501234567");
  for (const bad of ["", "123", "abc", "+7 777", null, undefined, 12345678901]) assert.equal(P.normalizePhone(bad), null, String(bad));
});
await test("заказ: самовывоз проходит, имя и телефон нормализуются", () => {
  const r = P.parseOrder(base); assert.ok(r.ok);
  assert.equal(r.value.name, "Айдос"); assert.equal(r.value.phone, "+77771580631"); assert.equal(r.value.address, null);
});
await test("заказ: цены из браузера не принимаются (в результате нет ни цены, ни суммы)", () => {
  const r = P.parseOrder({ ...base, price: 1, total: 1, items: [{ id: A, qty: 1, price: 1, name: "x" }] });
  assert.ok(r.ok); assert.deepEqual(r.value.items, [{ id: A, qty: 1 }]); assert.ok(!("price" in r.value) && !("total" in r.value));
});
await test("заказ: обязательные поля по способу получения", () => {
  assert.ok(!P.parseOrder({ ...base, service: "delivery" }).ok);
  assert.equal(P.parseOrder({ ...base, service: "delivery", address: "Валиханова 9" }).value.address, "Валиханова 9");
  assert.ok(!P.parseOrder({ ...base, service: "dine_in" }).ok);
  const d = P.parseOrder({ ...base, service: "dine_in", floor: "2", zone: "Кабинка 3", address: "лишнее" });
  assert.ok(d.ok && d.value.address === null && d.value.floor === "2" && d.value.zone === "Кабинка 3");
  assert.ok(!P.parseOrder({ ...base, service: "teleport" }).ok);
});
await test("заказ: отклоняет пустую корзину, плохие id и количество, ловушку для ботов, плохой ключ", () => {
  for (const items of [[], null, [{ id: "x", qty: 1 }], [{ id: A, qty: 0 }], [{ id: A, qty: 1.5 }], [{ id: A, qty: 51 }], [{ id: A, qty: -1 }]]) assert.ok(!P.parseOrder({ ...base, items }).ok);
  assert.ok(!P.parseOrder({ ...base, website: "http://spam" }).ok);
  assert.ok(!P.parseOrder({ ...base, idempotencyKey: "abc" }).ok); assert.ok(!P.parseOrder({ ...base, name: "  " }).ok);
  assert.ok(!P.parseOrder({ ...base, phone: "12" }).ok); assert.ok(!P.parseOrder({ ...base, comment: "я".repeat(501) }).ok);
});
await test("заказ: одинаковые блюда объединяются", () => {
  const r = P.parseOrder({ ...base, items: [{ id: A, qty: 2 }, { id: B, qty: 1 }, { id: A, qty: 3 }] });
  assert.deepEqual(r.value.items, [{ id: A, qty: 5 }, { id: B, qty: 1 }]);
});
await test("расчёт: сумма по ценам БД", () => {
  const r = priceOrder([{ id: A, qty: 2 }, { id: B, qty: 3 }], [dish(), dish({ id: B, name: "Самса", price_tzs: 500 })]);
  assert.ok(r.ok); assert.equal(r.subtotal, 51500); assert.equal(r.lines[0].line_total, 50000);
});
await test("расчёт: 18+, нет в наличии, снято с публикации, нет цены, не найдено — заказ отклоняется", () => {
  const cases = [[{ online_ok: false }, "restricted"], [{ availability: "out_of_stock" }, "unavailable"], [{ visible: false }, "not_found"], [{ price_tzs: null }, "no_price"]];
  for (const [o, reason] of cases) { const r = priceOrder([{ id: A, qty: 1 }], [dish(o)]); assert.ok(!r.ok); assert.equal(r.problems[0].reason, reason); }
  assert.equal(priceOrder([{ id: A, qty: 1 }], []).problems[0].reason, "not_found");
  const mixed = priceOrder([{ id: A, qty: 1 }, { id: B, qty: 1 }], [dish(), dish({ id: B, online_ok: false })]);
  assert.ok(!mixed.ok, "одна запрещённая позиция блокирует весь заказ");
  assert.match(problemText({ id: B, name: "Виски", reason: "restricted" }), /нельзя заказать через сайт/);
});
await test("WhatsApp: сообщение содержит все данные заказа и честный статус", () => {
  const m = buildWhatsappMessage({ orderNumber: "CR-1001", name: "Айдос", phone: "+77771580631", service: "delivery", address: "Валиханова, 9", comment: "Без лука",
    items: [{ name: "Бешбармак", qty: 1, unit: 25000, line: 25000 }, { name: "Самса", qty: 3, unit: 500, line: 1500 }], total: 26500 });
  for (const t of ["CR-1001", "Айдос", "+77771580631", "Доставка", "Валиханова, 9", "1. Бешбармак × 1 = 25 000 ₸", "2. Самса × 3 = 1 500 ₸", "Итого: 26 500 ₸", "Комментарий: Без лука", "ожидает подтверждения"])
    assert.ok(m.includes(t), t);
  assert.ok(!/принят/i.test(m), "сообщение не утверждает, что заказ принят");
  const d = buildWhatsappMessage({ orderNumber: "CR-2", name: "А", phone: "+7", service: "dine_in", floor: "2", zone: "Кабинка 3", items: [], total: 0 });
  assert.ok(d.includes("Этаж: 2") && d.includes("Зона / кабинка: Кабинка 3") && !d.includes("Адрес"));
});
await test("статусы: честные тексты для клиента", () => {
  assert.match(S.clientStatusText("awaiting_confirmation", false), /ресторан его ещё не подтвердил/);
  assert.match(S.clientStatusText("awaiting_confirmation", true), /подтверждения от ресторана пока нет/);
  assert.ok(!/принял/i.test(S.clientStatusText("awaiting_confirmation", true)));
  assert.equal(S.clientStatusText("accepted", false), "Ресторан принял заказ.");
  assert.equal(S.STATUSES.length, 9); for (const s of S.STATUSES) assert.ok(S.STATUS_LABEL[s]);
});
await test("статусы: допустимые переходы", () => {
  assert.deepEqual(S.allowedNext("awaiting_confirmation", "pickup"), ["accepted", "cancelled"]);
  assert.ok(S.allowedNext("ready", "delivery").includes("delivering")); assert.ok(!S.allowedNext("ready", "delivery").includes("handed_over"));
  assert.ok(S.allowedNext("ready", "pickup").includes("handed_over"));
  assert.deepEqual(S.allowedNext("completed", "pickup"), []); assert.deepEqual(S.allowedNext("cancelled", "pickup"), []);
  assert.ok(!S.allowedNext("awaiting_confirmation", "pickup").includes("completed"));
});
await test("корзина: добавление, количество, удаление, сумма", () => {
  let c = C.addItem([], { id: A, name: "Самса", price: 500 }); c = C.addItem(c, { id: A, name: "Самса", price: 500 }); c = C.addItem(c, { id: B, name: "Чай", price: 180 }, 3);
  assert.equal(c.length, 2); assert.equal(C.cartCount(c), 5); assert.equal(C.cartTotal(c), 1540);
  c = C.setQty(c, A, 5); assert.equal(C.cartTotal(c), 3040);
  c = C.setQty(c, A, 0); assert.equal(c.length, 1); c = C.removeItem(c, B); assert.equal(c.length, 0);
  assert.equal(C.setQty(C.addItem([], { id: A, name: "x", price: 1 }), A, 999)[0].qty, 50);
});
await test("корзина: восстановление после обновления страницы, повреждённые данные отбрасываются", () => {
  const saved = JSON.parse(JSON.stringify(C.addItem([], { id: A, name: "Самса", price: 500 }, 2)));
  assert.deepEqual(C.sanitizeCart(saved), saved);
  assert.deepEqual(C.sanitizeCart("мусор"), []); assert.deepEqual(C.sanitizeCart([{ id: "bad", name: "x", price: 1, qty: 1 }, { id: A, name: "x", price: -1, qty: 1 }, { id: A, name: "x", price: 1, qty: 0 }]), []);
  assert.equal(C.sanitizeCart([{ id: A, name: "x", price: 1, qty: 99 }])[0].qty, 50);
});
await test("корзина: цены обновляются по ответу сервера, недоступное блокируется", () => {
  const items = [{ id: A, name: "Старое", price: 100, qty: 1 }, { id: B, name: "Виски", price: 5000, qty: 1 }];
  const r = C.applyQuote(items, [{ id: A, name: "Новое", price: 120, ok: true }, { id: B, name: "Виски", price: 5000, ok: false, reason: "restricted" }]);
  assert.equal(r.items[0].price, 120); assert.deepEqual(r.priceChanged, ["Старое"]); assert.deepEqual(r.blocked, [B]);
});
await test("сервер: заказ в транзакции, защита от повтора, пересчёт по БД, лимит, закрытое заведение", () => {
  const d = text("lib/orders/db.ts");
  for (const t of ["withTransaction", "ON CONFLICT (idempotency_key) DO NOTHING", "priceOrder(", "DISH_ROWS_SQL", "restaurant_open", "delivery_enabled", "pickup_enabled", "interval '10 minutes'", "order_status_history", "ONLINE_ORDER_ALLOWED_SQL"]) assert.ok(d.includes(t), t);
  assert.ok(d.indexOf("idempotency_key = $1") < d.indexOf("restaurant_open"), "повтор возвращает уже сохранённый заказ до других проверок");
  assert.match(d, /DEFAULT|awaiting_confirmation/);
  const a = text("lib/orders/actions.ts"); assert.match(a, /parseOrder\(/); assert.ok(!/raw\??\.(price|total|sum)|input\??\.(price|total)/i.test(a), "действие не читает цены и сумму из запроса");
});
await test("запрет 18+: в расчёте, в публичной корзине и в триггере БД", () => {
  assert.match(text("lib/orders/db.ts"), /ONLINE_ORDER_ALLOWED_SQL AS online_ok|\$\{ONLINE_ORDER_ALLOWED_SQL\}/);
  assert.match(text("components/menu/AddToCartSlot.tsx"), /!dish\.orderable\) return null/);
  assert.match(readFileSync(path.join(root, "migrations/004_age_restriction.sql"), "utf8"), /CREATE OR REPLACE FUNCTION forbid_restricted_order_item[\s\S]*is_age_restricted/);
  assert.match(text("lib/orders/actions.ts"), /restricted/);
});
await test("клиент: защита от двойной отправки, ключ повтора, очистка корзины после успеха, WhatsApp только по клику", () => {
  const v = text("components/cart/CartView.tsx");
  for (const t of ["sending.current", "idempotencyKey: cart.idempotencyKey", "cart.clear()", "disabled={pending"]) assert.ok(v.includes(t), t);
  const p = text("components/cart/CartProvider.tsx");
  assert.match(p, /clear = useCallback\(\(\) => \{ setItems\(\[\]\); setKey\(crypto\.randomUUID\(\)\)/); assert.match(p, /localStorage/);
  assert.match(text("components/cart/WhatsappButton.tsx"), /<a href=\{href\} target="_blank"/);
  assert.ok(!/window\.open|location\.href\s*=/.test(v + text("components/cart/WhatsappButton.tsx")), "WhatsApp не открывается автоматически");
});
await test("страница заказа: честный статус, сообщение строится из сохранённого заказа", () => {
  const o = text("app/(site)/order/[id]/page.tsx");
  assert.match(o, /clientStatusText\(/); assert.match(o, /buildWhatsappMessage\(/); assert.match(o, /dish_name/); assert.match(o, /не означает, что ресторан принял заказ/);
});
await test("админка заказов: проверка роли, допустимые переходы, история", () => {
  const a = text("app/admin/(panel)/orders/actions.ts");
  assert.match(a, /actionUser\("orders\.manage"\)/); assert.match(a, /allowedNext\(/); assert.match(a, /order_status_history/); assert.match(a, /FOR UPDATE/);
  for (const f of ["orders/page.tsx", "orders/[id]/page.tsx", "order-history/page.tsx"]) assert.match(text(`app/admin/(panel)/${f}`), /requirePermission\("orders\.manage"\)/);
});
await test("оплаты нет: онлайн-оплата и предоплата не реализованы", () => {
  for (const f of walk(src("")).filter((x) => /\.(ts|tsx)$/.test(x))) assert.ok(!/stripe|kaspi|cloudpayments|payment_intent|предоплат[аы]\s+(онлайн|картой)/i.test(readFileSync(f, "utf8")), f);
});
console.log(`\nПройдено тестов: ${n}`);
