import type { Metadata } from "next";
import { BookingForm } from "@/components/booking/BookingForm";
import { getBookableZones } from "@/lib/bookings/db";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Бронирование столиков — CREDO RESTAURANT" };

export default async function BookingPage() {
  const [zones, s] = await Promise.all([getBookableZones().catch(() => []), getSettings()]);
  return (
    <div className="container-x pb-24 pt-28">
      <h1 className="h2 mb-2">Бронирование</h1>
      <p className="lead mb-8">Выберите этаж или балкон, дату, время и количество гостей. Свободные кабинки отображаются сразу.</p>
      <BookingForm zones={zones} open={s.restaurantOpen} />
    </div>
  );
}
