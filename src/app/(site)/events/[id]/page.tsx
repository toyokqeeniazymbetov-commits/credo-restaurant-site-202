import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEventBooking, whenOf } from "@/lib/bookings/db";
import { BOOKING_LABEL, bookingClientText, shortId } from "@/lib/bookings/status";
import { buildEventMessage } from "@/lib/bookings/whatsapp";
import { whatsappHref } from "@/lib/contact";
import { formatTzs } from "@/lib/format";
import { isUuidLike } from "@/lib/orders/uuid";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ваша заявка — CREDO RESTAURANT", robots: { index: false, follow: false } };

export default async function EventStatusPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuidLike(id)) notFound();
  const [e, s] = await Promise.all([getEventBooking(id), getSettings()]);
  if (!e) notFound();
  const when = whenOf(e);
  const wa = whatsappHref(s.whatsappNumber, buildEventMessage({ code: shortId(e.id), kind: e.kind, name: e.customer_name ?? "", phone: e.phone ?? "", packageName: e.package_name ?? "", pricePerPerson: e.price_per_person_tzs ?? 0, when, guests: e.guests ?? 0, total: e.estimated_total_tzs ?? 0, eventType: e.event_type, comment: e.comment }));
  return (
    <div className="container-x max-w-2xl pb-24 pt-28">
      <p className="kicker">Заявка на {e.kind === "banquet" ? "банкет" : "садақа"} {shortId(e.id)}</p>
      <h1 className="h2">{BOOKING_LABEL[e.status] ?? e.status}</h1>
      <p className={`mt-4 rounded-xl border px-4 py-3 ${e.status === "pending" ? "border-gold/50 bg-gold/10 text-beige" : "border-milk/20"}`}>{bookingClientText(e.status)}</p>
      {e.status === "pending" && (
        <div className="mt-6">
          {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold">Отправить заявку в WhatsApp</a> : <p className="text-sm text-milk/70">Позвоните в ресторан: {s.phone ?? ""}</p>}
          <p className="mt-2 text-xs text-milk/55">Открытие WhatsApp не означает, что ресторан подтвердил заявку.</p>
        </div>
      )}
      <dl className="adm-card mt-8 space-y-1 p-5 text-sm">
        <div>Предложение: <b>{e.package_name}</b> ({formatTzs(e.price_per_person_tzs ?? 0)} на человека)</div><div>Когда: <b>{when}</b></div>
        <div>Гостей: <b>{e.guests}</b></div><div>Предварительная сумма: <b className="text-gold">{formatTzs(e.estimated_total_tzs ?? 0)}</b> (цена × гости; итог подтверждает ресторан)</div>
        <div>Имя: {e.customer_name}, телефон: {e.phone}</div>{e.event_type && <div>Тип мероприятия: {e.event_type}</div>}{e.comment && <div>Комментарий: {e.comment}</div>}
      </dl>
      <Link href="/" className="btn btn-ghost mt-8">На главную</Link>
    </div>
  );
}
