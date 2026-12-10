import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTableBooking, whenOf } from "@/lib/bookings/db";
import { BOOKING_LABEL, bookingClientText, shortId } from "@/lib/bookings/status";
import { buildTableMessage } from "@/lib/bookings/whatsapp";
import { whatsappHref } from "@/lib/contact";
import { isUuidLike } from "@/lib/orders/uuid";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ваше бронирование — CREDO RESTAURANT", robots: { index: false, follow: false } };

export default async function BookingStatusPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuidLike(id)) notFound();
  const [b, s] = await Promise.all([getTableBooking(id), getSettings()]);
  if (!b) notFound();
  const when = whenOf(b);
  const wa = whatsappHref(s.whatsappNumber, buildTableMessage({ code: shortId(b.id), name: b.customer_name ?? "", phone: b.phone ?? "", zone: b.zone_name, booth: b.booth_name, when, guests: b.guests ?? 0, comment: b.comment }));
  return (
    <div className="container-x max-w-2xl pb-24 pt-28">
      <p className="kicker">Бронирование {shortId(b.id)}</p>
      <h1 className="h2">{BOOKING_LABEL[b.status] ?? b.status}</h1>
      <p className={`mt-4 rounded-xl border px-4 py-3 ${b.status === "pending" ? "border-gold/50 bg-gold/10 text-beige" : "border-milk/20"}`}>{bookingClientText(b.status)}</p>
      {b.status === "pending" && (
        <div className="mt-6">
          {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold">Отправить заявку в WhatsApp</a> : <p className="text-sm text-milk/70">Позвоните в ресторан: {s.phone ?? ""}</p>}
          <p className="mt-2 text-xs text-milk/55">Открытие WhatsApp не означает, что ресторан подтвердил бронь.</p>
        </div>
      )}
      <dl className="adm-card mt-8 space-y-1 p-5 text-sm">
        <div>Где: <b>{b.zone_name}{b.booth_name ? `, ${b.booth_name}` : ""}</b></div><div>Когда: <b>{when}</b></div><div>Гостей: <b>{b.guests}</b></div>
        <div>Имя: {b.customer_name}, телефон: {b.phone}</div>{b.comment && <div>Комментарий: {b.comment}</div>}
      </dl>
      <Link href="/" className="btn btn-ghost mt-8">На главную</Link>
    </div>
  );
}
