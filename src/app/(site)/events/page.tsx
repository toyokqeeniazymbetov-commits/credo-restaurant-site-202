import type { Metadata } from "next";
import { EventForm } from "@/components/booking/EventForm";
import { getPublishedPackages } from "@/lib/bookings/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Банкет и садақа — заявка — CREDO RESTAURANT" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ package?: string }> }) {
  const [{ package: pid }, packages] = await Promise.all([searchParams, getPublishedPackages().catch(() => [])]);
  return (
    <div className="container-x pb-24 pt-28">
      <h1 className="h2 mb-2">Заявка на банкет или садақа</h1>
      <p className="lead mb-8">Выберите предложение, дату и количество гостей. Предварительная сумма считается автоматически.</p>
      <EventForm packages={packages} initialId={pid} />
    </div>
  );
}
