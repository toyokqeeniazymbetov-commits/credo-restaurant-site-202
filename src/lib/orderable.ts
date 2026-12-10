/**
 * Единое правило «можно ли заказать блюдо через сайт». Используется в публичном меню сейчас
 * и обязано использоваться корзиной и оформлением заказа (этапы 8–9) на сервере.
 * Запрет по возрастному признаку проверяется ещё и в базе (триггер order_items).
 */
export const ONLINE_ORDER_ALLOWED_SQL = `(
  c.allow_online_order AND NOT c.is_age_restricted AND NOT d.is_age_restricted
  AND COALESCE(p.allow_online_order, true) AND NOT COALESCE(p.is_age_restricted, false)
)`;

export function isOrderable(i: { onlineAllowed: boolean; availability: string; price: number | null }): boolean {
  return i.onlineAllowed && i.availability === "in_stock" && i.price != null;
}
