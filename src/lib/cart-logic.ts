// Логика корзины в браузере (чистая). Хранятся id, название и цена только для показа; при оформлении цены считает сервер.
export interface CartItem { id: string; name: string; price: number; qty: number }
export const MAX_QTY = 50;
export const MAX_LINES = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function addItem(items: CartItem[], d: { id: string; name: string; price: number }, qty = 1): CartItem[] {
  const i = items.findIndex((x) => x.id === d.id);
  if (i >= 0) return items.map((x, k) => (k === i ? { ...x, qty: Math.min(MAX_QTY, x.qty + qty) } : x));
  return items.length >= MAX_LINES ? items : [...items, { id: d.id, name: d.name, price: d.price, qty: Math.min(MAX_QTY, qty) }];
}
export function setQty(items: CartItem[], id: string, qty: number): CartItem[] {
  if (!Number.isFinite(qty) || qty < 1) return items.filter((x) => x.id !== id);
  return items.map((x) => (x.id === id ? { ...x, qty: Math.min(MAX_QTY, Math.floor(qty)) } : x));
}
export const removeItem = (items: CartItem[], id: string) => items.filter((x) => x.id !== id);
export const cartTotal = (items: CartItem[]) => items.reduce((s, x) => s + x.price * x.qty, 0);
export const cartCount = (items: CartItem[]) => items.reduce((s, x) => s + x.qty, 0);

/** Читает сохранённую корзину: любые повреждённые данные отбрасываются. */
export function sanitizeCart(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CartItem[] = [];
  for (const x of raw as Partial<CartItem>[]) {
    if (out.length >= MAX_LINES) break;
    if (typeof x?.id === "string" && UUID.test(x.id) && typeof x.name === "string" && Number.isInteger(x.price) && (x.price as number) >= 0
      && Number.isInteger(x.qty) && (x.qty as number) >= 1 && !out.some((o) => o.id === x.id))
      out.push({ id: x.id, name: x.name.slice(0, 150), price: x.price as number, qty: Math.min(MAX_QTY, x.qty as number) });
  }
  return out;
}

/** Обновляет названия и цены по ответу сервера; позиции, которых нет в ответе или недоступных, помечает. */
export function applyQuote(items: CartItem[], quote: { id: string; name: string; price: number | null; ok: boolean; reason?: string }[]) {
  const q = new Map(quote.map((x) => [x.id, x]));
  const changes: string[] = [];
  const next = items.map((it) => {
    const s = q.get(it.id);
    if (!s || s.price == null) return it;
    if (s.price !== it.price) changes.push(it.name);
    return { ...it, name: s.name, price: s.price };
  });
  const blocked = items.filter((it) => { const s = q.get(it.id); return !s || !s.ok; }).map((it) => it.id);
  return { items: next, blocked, priceChanged: changes };
}
