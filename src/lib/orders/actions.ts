"use server";

import { isUuidLike } from "@/lib/orders/uuid";
import { query } from "@/lib/db";
import { notify } from "@/lib/telegram";
import { orderText } from "@/lib/notify-text";
import { createOrder, getOrder, loadDishRows } from "./db";
import { parseItems, parseOrder } from "./parse";

export type PlaceResult = { ok: true; id: string } | { ok: false; error: string };

/** Оформление заказа. Принимает только id блюд и количество; названия, цены и итог считаются на сервере. */
export async function placeOrderAction(raw: Record<string, unknown>): Promise<PlaceResult> {
  const parsed = parseOrder(raw ?? {});
  if (!parsed.ok) return { ok: false, error: parsed.error };
  try {
    const r = await createOrder(parsed.value);
    if (!r.ok) return { ok: false, error: r.error };
    if (!r.duplicate) {
      const d = await getOrder(r.id);
      if (d) await notify("order", orderText({ orderNumber: d.order.order_number, name: d.order.customer_name, phone: d.order.phone, service: d.order.service_type, address: d.order.address,
        floor: d.order.floor_label, zone: d.order.zone_label, comment: d.order.comment, total: d.order.total_tzs, items: d.items.map((x) => ({ name: x.dish_name, qty: x.quantity })) }), { type: "order", id: d.order.id });
    }
    return { ok: true, id: r.id };
  } catch (e) {
    console.error("[order.place]", e instanceof Error ? e.message : e);
    return { ok: false, error: "Не удалось оформить заказ. Попробуйте позже." };
  }
}

export interface QuoteLine { id: string; name: string; price: number | null; ok: boolean; reason?: string }

/** Актуальные названия, цены и доступность для корзины (только чтение). */
export async function quoteCartAction(items: unknown): Promise<QuoteLine[]> {
  const list = parseItems(items);
  if (!list) return [];
  try {
    const rows = await loadDishRows(list.map((i) => i.id));
    return list.map((it): QuoteLine => {
      const d = rows.find((r) => r.id === it.id);
      if (!d || !d.visible) return { id: it.id, name: "", price: null, ok: false, reason: "not_found" };
      if (!d.online_ok) return { id: it.id, name: d.name, price: d.price_tzs, ok: false, reason: "restricted" };
      if (d.availability !== "in_stock" || d.price_tzs == null) return { id: it.id, name: d.name, price: d.price_tzs, ok: false, reason: "unavailable" };
      return { id: it.id, name: d.name, price: d.price_tzs, ok: true };
    });
  } catch (e) {
    console.error("[cart.quote]", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Отмечает, что клиент открыл WhatsApp. Это НЕ подтверждение заказа рестораном. */
export async function markWhatsappOpenedAction(orderId: string): Promise<void> {
  if (!isUuidLike(orderId)) return;
  await query("UPDATE orders SET whatsapp_opened_at = now() WHERE id = $1 AND whatsapp_opened_at IS NULL", [orderId]);
}
