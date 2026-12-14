import { query, withTransaction } from "@/lib/db";
import { ONLINE_ORDER_ALLOWED_SQL } from "@/lib/orderable";
import type { OrderInput } from "./parse";
import { priceOrder, problemText, type DbDish } from "./pricing";

/** Актуальные данные блюд из БД: опубликовано ли, в наличии ли, разрешён ли онлайн-заказ (в т.ч. запрет 18+). */
export const DISH_ROWS_SQL = `
  SELECT d.id, d.name, d.price_tzs, d.availability,
         (d.status = 'published' AND c.status = 'published' AND (p.id IS NULL OR p.status = 'published')) AS visible,
         ${ONLINE_ORDER_ALLOWED_SQL} AS online_ok
  FROM dishes d JOIN categories c ON c.id = d.category_id LEFT JOIN categories p ON p.id = c.parent_id
  WHERE d.id = ANY($1::uuid[])`;

export async function loadDishRows(ids: string[]): Promise<DbDish[]> {
  return query<DbDish>(DISH_ROWS_SQL, [ids]);
}

export type CreateResult = { ok: true; id: string; duplicate: boolean } | { ok: false; error: string };

export async function createOrder(input: OrderInput): Promise<CreateResult> {
  const nowAlmaty = new Date().toLocaleTimeString("en-GB", {
    timeZone: "Asia/Almaty",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  if (nowAlmaty < "10:00") {
    return { ok: false, error: "Заказы через сайт принимаются с 10:00 до 00:00." };
  }
  // Повторная отправка того же заказа возвращает уже сохранённый заказ
  const dup = await query<{ id: string }>("SELECT id FROM orders WHERE idempotency_key = $1", [input.idempotencyKey]);
  if (dup[0]) return { ok: true, id: dup[0].id, duplicate: true };

  const flagRows = await query<{ key: string; value: unknown }>(
    "SELECT key, value FROM site_settings WHERE key IN ('restaurant_open','delivery_enabled','pickup_enabled')");
  const flag = Object.fromEntries(flagRows.map((r) => [r.key, r.value]));
  if (flag.restaurant_open === false) return { ok: false, error: "Ресторан временно закрыт, заказы через сайт сейчас не принимаются." };
  if (input.service === "delivery" && flag.delivery_enabled === false) return { ok: false, error: "Доставка сейчас отключена." };
  if (input.service === "pickup" && flag.pickup_enabled === false) return { ok: false, error: "Самовывоз сейчас отключён." };

  const [{ n }] = await query<{ n: number }>("SELECT count(*)::int AS n FROM orders WHERE phone = $1 AND created_at > now() - interval '10 minutes'", [input.phone]);
  if (n >= 5) return { ok: false, error: "Слишком много заказов с этого номера. Подождите несколько минут или позвоните в ресторан." };

  try {
    return await withTransaction<CreateResult>(async (c) => {
      const rows = (await c.query<DbDish>(DISH_ROWS_SQL, [input.items.map((i) => i.id)])).rows;
      const priced = priceOrder(input.items, rows);
      if (!priced.ok) return { ok: false, error: priced.problems.map(problemText).join(" ") + " Обновите корзину." };

      const ins = await c.query<{ id: string }>(
        `INSERT INTO orders (service_type, customer_name, phone, address, floor_label, zone_label, comment, subtotal_tzs, total_tzs, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9) ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
        [input.service, input.name, input.phone, input.address, input.floor, input.zone, input.comment, priced.subtotal, input.idempotencyKey]);
      if (!ins.rows.length) {
        const ex = await c.query<{ id: string }>("SELECT id FROM orders WHERE idempotency_key = $1", [input.idempotencyKey]);
        return { ok: true, id: ex.rows[0].id, duplicate: true };
      }
      const id = ins.rows[0].id;
      for (const l of priced.lines)
        await c.query("INSERT INTO order_items (order_id, dish_id, dish_name, unit_price_tzs, quantity) VALUES ($1,$2,$3,$4,$5)", [id, l.dish_id, l.name, l.unit_price, l.qty]);
      await c.query("INSERT INTO order_status_history (order_id, from_status, to_status, note) VALUES ($1, NULL, 'awaiting_confirmation', 'Заказ оформлен на сайте')", [id]);
      return { ok: true, id, duplicate: false };
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("not available for online ordering")) return { ok: false, error: "Часть позиций нельзя заказать через сайт." };
    console.error("[order.create]", msg);
    return { ok: false, error: "Не удалось сохранить заказ. Попробуйте ещё раз." };
  }
}

export interface OrderRow {
  id: string; order_number: string; service_type: "delivery" | "pickup" | "dine_in"; status: string; customer_name: string; phone: string;
  address: string | null; floor_label: string | null; zone_label: string | null; comment: string | null; total_tzs: number;
  whatsapp_opened_at: Date | null; created_at: Date;
}
export interface OrderItemRow { dish_name: string; unit_price_tzs: number; quantity: number; line_total_tzs: number }

export async function getOrder(id: string): Promise<{ order: OrderRow; items: OrderItemRow[] } | null> {
  const o = (await query<OrderRow>(
    `SELECT id, order_number, service_type, status, customer_name, phone, address, floor_label, zone_label, comment, total_tzs, whatsapp_opened_at, created_at
     FROM orders WHERE id = $1`, [id]))[0];
  if (!o) return null;
  const items = await query<OrderItemRow>("SELECT dish_name, unit_price_tzs, quantity, line_total_tzs FROM order_items WHERE order_id = $1 ORDER BY id", [id]);
  return { order: o, items };
}
