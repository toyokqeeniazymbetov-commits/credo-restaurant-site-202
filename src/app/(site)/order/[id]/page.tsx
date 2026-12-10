import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WhatsappButton } from "@/components/cart/WhatsappButton";
import { formatTzs } from "@/lib/format";
import { whatsappHref } from "@/lib/contact";
import { getOrder } from "@/lib/orders/db";
import { clientStatusText, SERVICE_LABEL, STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";
import { isUuidLike } from "@/lib/orders/uuid";
import { buildWhatsappMessage } from "@/lib/orders/whatsapp";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ваш заказ — CREDO RESTAURANT", robots: { index: false, follow: false } };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuidLike(id)) notFound();
  const [data, s] = await Promise.all([getOrder(id), getSettings()]);
  if (!data) notFound();
  const { order: o, items } = data;
  const pending = o.status === "awaiting_confirmation" || o.status === "new";
  const message = buildWhatsappMessage({
    orderNumber: o.order_number, name: o.customer_name, phone: o.phone, service: o.service_type, address: o.address, floor: o.floor_label,
    zone: o.zone_label, comment: o.comment, total: o.total_tzs,
    items: items.map((i) => ({ name: i.dish_name, qty: i.quantity, unit: i.unit_price_tzs, line: i.line_total_tzs })),
  });
  const wa = whatsappHref(s.whatsappNumber, message);

  return (
    <div className="container-x max-w-2xl pb-24 pt-28">
      <p className="kicker">Заказ {o.order_number}</p>
      <h1 className="h2">{STATUS_LABEL[o.status as OrderStatus] ?? o.status}</h1>
      <p className={`mt-4 rounded-xl border px-4 py-3 ${pending ? "border-gold/50 bg-gold/10 text-beige" : "border-milk/20"}`}>{clientStatusText(o.status, Boolean(o.whatsapp_opened_at))}</p>

      {pending && (
        <div className="mt-6">
          {wa ? <WhatsappButton orderId={o.id} href={wa} /> : <p className="text-sm text-milk/70">Номер WhatsApp ресторана не настроен. Позвоните: {s.phone ?? "в ресторан"}.</p>}
          <p className="mt-2 text-xs text-milk/55">Откроется WhatsApp с готовым сообщением. Нажмите «Отправить» там. Открытие WhatsApp не означает, что ресторан принял заказ.</p>
        </div>
      )}

      <section className="adm-card mt-8 p-5">
        <ul className="divide-y divide-milk/10">
          {items.map((i, k) => (
            <li key={k} className="flex justify-between gap-4 py-2.5"><span>{i.dish_name} × {i.quantity}</span><span className="font-semibold">{formatTzs(i.line_total_tzs)}</span></li>
          ))}
        </ul>
        <p className="mt-3 flex justify-between border-t border-milk/20 pt-3 text-lg font-extrabold"><span>Итого</span><span className="text-gold">{formatTzs(o.total_tzs)}</span></p>
      </section>

      <dl className="mt-6 space-y-1 text-sm text-milk/75">
        <div>Способ получения: <b>{SERVICE_LABEL[o.service_type]}</b></div>
        {o.address && <div>Адрес: {o.address}</div>}
        {(o.floor_label || o.zone_label) && <div>Место: {[o.floor_label, o.zone_label].filter(Boolean).join(", ")}</div>}
        <div>Имя: {o.customer_name}, телефон: {o.phone}</div>
        {o.comment && <div>Комментарий: {o.comment}</div>}
      </dl>
      <Link href="/menu" className="btn btn-ghost mt-8">Вернуться в меню</Link>
    </div>
  );
}
