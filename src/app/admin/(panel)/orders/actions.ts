"use server";

import { redirect } from "next/navigation";
import { audit } from "@/lib/auth/audit";
import { actionUser } from "@/lib/auth/guard";
import { withTransaction } from "@/lib/db";
import { isUuid } from "@/lib/admin/util";
import { notify } from "@/lib/telegram";
import { orderText } from "@/lib/notify-text";
import { getOrder } from "@/lib/orders/db";
import { allowedNext, STATUSES } from "@/lib/orders/status";

/** Смена статуса заказа: только Owner/Admin (проверка на сервере), только по разрешённым переходам, с записью в историю. */
export async function changeOrderStatusAction(fd: FormData): Promise<void> {
  const user = await actionUser("orders.manage");
  if (!user) redirect("/admin?denied=1");
  const id = fd.get("id"); const to = String(fd.get("to") ?? "");
  if (!isUuid(id) || !(STATUSES as readonly string[]).includes(to)) redirect("/admin/orders?m=e_invalid");
  const note = String(fd.get("note") ?? "").trim().slice(0, 300) || null;
  const result = await withTransaction(async (c) => {
    const r = await c.query<{ status: string; service_type: string }>("SELECT status, service_type FROM orders WHERE id = $1 FOR UPDATE", [id]);
    if (!r.rows.length) return "e_notfound";
    if (!allowedNext(r.rows[0].status, r.rows[0].service_type).includes(to as never)) return "e_transition";
    await c.query("UPDATE orders SET status = $2 WHERE id = $1", [id, to]);
    await c.query("INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, note) VALUES ($1,$2,$3,$4,$5)", [id, r.rows[0].status, to, user.id, note]);
    return "status_changed";
  });
  if (result === "status_changed") {
    await audit(user.id, "order.status", "order", id, { to });
    if (to === "cancelled") {
      const d = await getOrder(id as string);
      if (d) await notify("order_cancelled", orderText({ orderNumber: d.order.order_number, name: d.order.customer_name, phone: d.order.phone, service: d.order.service_type, total: d.order.total_tzs, items: d.items.map((x) => ({ name: x.dish_name, qty: x.quantity })) }, "cancelled"), { type: "order", id: id as string });
    }
  }
  redirect(`/admin/orders/${id}?m=${result}`);
}
