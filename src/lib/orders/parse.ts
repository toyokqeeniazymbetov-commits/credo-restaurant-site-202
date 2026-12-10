// Проверка входящего заказа (чистая логика). Цены из браузера НЕ принимаются: клиент присылает только id блюд и количество.
export type Service = "delivery" | "pickup" | "dine_in";
export interface OrderInput {
  items: { id: string; qty: number }[]; service: Service; name: string; phone: string;
  address: string | null; floor: string | null; zone: string | null; comment: string | null; idempotencyKey: string;
}
export const MAX_QTY = 50;
export const MAX_LINES = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const d = raw.replace(/\D/g, "");
  if (d.length === 11 && (d[0] === "7" || d[0] === "8")) return `+7${d.slice(1)}`;
  if (d.length === 10) return `+7${d}`;
  if (raw.trim().startsWith("+") && d.length >= 11 && d.length <= 15) return `+${d}`;
  return null;
}

export function parseItems(raw: unknown): { id: string; qty: number }[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const map = new Map<string, number>();
  for (const x of raw) {
    const it = x as { id?: unknown; qty?: unknown };
    if (typeof it?.id !== "string" || !UUID.test(it.id) || !Number.isInteger(it.qty) || (it.qty as number) < 1 || (it.qty as number) > MAX_QTY) return null;
    map.set(it.id, Math.min(MAX_QTY, (map.get(it.id) ?? 0) + (it.qty as number)));
  }
  return map.size > MAX_LINES ? null : [...map].map(([id, qty]) => ({ id, qty }));
}

type R = { ok: true; value: OrderInput } | { ok: false; error: string };
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max + 1) : "");

export function parseOrder(raw: Record<string, unknown>): R {
  if (clean(raw.website, 50)) return { ok: false, error: "Не удалось отправить заказ." }; // ловушка для ботов
  const items = parseItems(raw.items);
  if (!items) return { ok: false, error: "Корзина пуста или содержит некорректные позиции." };
  const service = raw.service;
  if (service !== "delivery" && service !== "pickup" && service !== "dine_in") return { ok: false, error: "Выберите способ получения." };
  const name = clean(raw.name, 80);
  if (!name) return { ok: false, error: "Укажите имя." };
  if (name.length > 80) return { ok: false, error: "Имя не длиннее 80 символов." };
  const phone = normalizePhone(raw.phone);
  if (!phone) return { ok: false, error: "Укажите корректный номер телефона, например +7 777 123 45 67." };
  const address = clean(raw.address, 250), floor = clean(raw.floor, 40), zone = clean(raw.zone, 60);
  const comment = typeof raw.comment === "string" ? raw.comment.replace(/\r/g, "").trim() : "";
  if (comment.length > 500) return { ok: false, error: "Комментарий не длиннее 500 символов." };
  if (service === "delivery" && !address) return { ok: false, error: "Укажите адрес доставки." };
  if (address.length > 250 || floor.length > 40 || zone.length > 60) return { ok: false, error: "Одно из полей слишком длинное." };
  if (service === "dine_in" && !floor && !zone) return { ok: false, error: "Укажите этаж и зону или номер кабинки." };
  const key = raw.idempotencyKey;
  if (typeof key !== "string" || !UUID.test(key)) return { ok: false, error: "Обновите страницу и повторите отправку." };
  return { ok: true, value: {
    items, service, name, phone, idempotencyKey: key.toLowerCase(),
    address: service === "delivery" ? address : null,
    floor: service === "dine_in" ? floor || null : null, zone: service === "dine_in" ? zone || null : null,
    comment: comment || null,
  } };
}
