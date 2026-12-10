import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/Flash";
import { fmtDate } from "@/components/admin/OrdersTable";
import { ConfirmButton } from "../../users/ConfirmButton";
import { requirePermission } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin/util";
import { query } from "@/lib/db";
import { formatTzs } from "@/lib/format";
import { getOrder } from "@/lib/orders/db";
import { allowedNext, SERVICE_LABEL, STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";
import { changeOrderStatusAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  await requirePermission("orders.manage");
  const { id } = await params; const { m } = await searchParams;
  if (!isUuid(id)) notFound();
  const data = await getOrder(id);
  if (!data) notFound();
  const { order: o, items } = data;
  const history = await query<{ from_status: string | null; to_status: string; created_at: Date; note: string | null; by: string | null }>(
    `SELECT h.from_status, h.to_status, h.created_at, h.note, u.name AS by FROM order_status_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.order_id = $1 ORDER BY h.created_at, h.id`, [id]);
  const next = allowedNext(o.status, o.service_type);
  const label = (s: string) => STATUS_LABEL[s as OrderStatus] ?? s;

  return (
    <div className="max-w-3xl">
      <Link href="/admin/orders" className="text-sm text-milk/60">← К заказам</Link>
      <h1 className="h2 mt-2">Заказ {o.order_number}</h1>
      <p className="mt-1 text-milk/70">{fmtDate(o.created_at)} · {SERVICE_LABEL[o.service_type]} · <b className="text-gold">{label(o.status)}</b></p>
      <div className="mt-4"><Flash m={m} /></div>

      {o.whatsapp_opened_at && o.status === "awaiting_confirmation" && <p className="mb-4 text-sm text-beige">Клиент открыл WhatsApp ({fmtDate(o.whatsapp_opened_at)}), но это не подтверждение: проверьте сообщение в WhatsApp или позвоните клиенту.</p>}

      <section className="adm-card p-5">
        <ul className="divide-y divide-milk/10">{items.map((i, k) => <li key={k} className="flex justify-between gap-4 py-2"><span>{i.dish_name} × {i.quantity} <span className="text-sm text-milk/50">({formatTzs(i.unit_price_tzs)})</span></span><b>{formatTzs(i.line_total_tzs)}</b></li>)}</ul>
        <p className="mt-3 flex justify-between border-t border-milk/20 pt-3 text-lg font-extrabold"><span>Итого</span><span className="text-gold">{formatTzs(o.total_tzs)}</span></p>
      </section>

      <section className="adm-card mt-4 space-y-1 p-5 text-sm">
        <p>Клиент: <b>{o.customer_name}</b>, <a className="underline" href={`tel:${o.phone}`}>{o.phone}</a></p>
        {o.address && <p>Адрес: {o.address}</p>}
        {(o.floor_label || o.zone_label) && <p>Место: {[o.floor_label, o.zone_label].filter(Boolean).join(", ")}</p>}
        {o.comment && <p>Комментарий: {o.comment}</p>}
      </section>

      {next.length > 0 && (
        <section className="adm-card mt-4 p-5">
          <h2 className="mb-3 font-bold">Изменить статус</h2>
          <div className="flex flex-wrap gap-2">
            {next.map((s) => (
              <form key={s} action={changeOrderStatusAction}>
                <input type="hidden" name="id" value={o.id} /><input type="hidden" name="to" value={s} />
                {s === "cancelled"
                  ? <ConfirmButton message="Отменить заказ?" className="btn btn-ghost btn-danger btn-sm">{label(s)}</ConfirmButton>
                  : <button type="submit" className="btn btn-gold btn-sm">{label(s)}</button>}
              </form>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 font-bold">История</h2>
        <ul className="space-y-1 text-sm text-milk/70">
          {history.map((h, k) => <li key={k}>{fmtDate(h.created_at)}: {h.from_status ? `${label(h.from_status)} → ` : ""}<b>{label(h.to_status)}</b>{h.by ? ` (${h.by})` : ""}{h.note ? `. ${h.note}` : ""}</li>)}
        </ul>
      </section>
    </div>
  );
}
