import { BlockForm, TableBookingCard, type TableRow } from "@/components/admin/BookingBits";
import { Flash } from "@/components/admin/Flash";
import { requirePermission } from "@/lib/auth/guard";
import { createBlockAction } from "@/lib/admin/venue-actions";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string; tab?: string }> }) {
  await requirePermission("bookings.manage");
  const sp = await searchParams; const past = sp.tab === "past";
  const [rows, zones, booths] = await Promise.all([
    query<TableRow>(
      `SELECT b.id, b.status, z.name AS zone_name, bo.name AS booth_name, b.guests, b.customer_name, b.phone, b.comment, b.starts_at, b.ends_at
       FROM table_bookings b JOIN zones z ON z.id = b.zone_id LEFT JOIN booths bo ON bo.id = b.booth_id
       WHERE ${past ? "b.ends_at <= now() OR b.status IN ('rejected','cancelled','completed')" : "b.ends_at > now() AND b.status IN ('pending','confirmed','blocked')"}
       ORDER BY ${past ? "b.starts_at DESC" : "b.starts_at"} LIMIT 200`),
    query<{ id: string; label: string }>("SELECT id, name AS label FROM zones ORDER BY sort_order"),
    query<{ id: string; label: string }>("SELECT b.id, z.name || ', ' || b.name AS label FROM booths b JOIN zones z ON z.id = b.zone_id WHERE b.is_active ORDER BY z.sort_order, b.sort_order"),
  ]);
  return (
    <div className="max-w-3xl">
      <h1 className="h2 mb-2">Бронирование кабинок</h1>
      <p className="lead mb-6">Заявки с сайта. Подтверждаете и отклоняете их вы: клиент увидит «подтверждено» только после вашего действия.</p>
      <Flash m={sp.m} e={sp.e} />
      <div className="mb-4 flex gap-2"><a href="/admin/bookings" className={`chip ${past ? "" : "bg-gold !text-ink"}`}>Предстоящие</a><a href="/admin/bookings?tab=past" className={`chip ${past ? "bg-gold !text-ink" : ""}`}>Архив</a></div>
      {rows.length ? <ul className="space-y-2">{rows.map((b) => <TableBookingCard key={b.id} b={b} back="/admin/bookings" />)}</ul> : <p className="adm-card p-8 text-center text-milk/70">Бронирований нет.</p>}

      <h2 className="mb-3 mt-10 text-lg font-bold">Закрыть время</h2>
      <p className="mb-3 text-sm text-milk/60">Закрытое время недоступно клиентам. Чтобы открыть его снова, нажмите «Открыть время» в списке выше.</p>
      <h3 className="mb-2 font-semibold">Вся зона (например, балкон)</h3>
      <BlockForm kind="table" targets={zones} back="/admin/bookings" />
      <h3 className="mb-2 mt-6 font-semibold">Отдельная кабинка</h3>
      <form action={createBlockAction} className="adm-card grid gap-3 p-4 sm:grid-cols-2">
        <input type="hidden" name="kind" value="table" /><input type="hidden" name="back" value="/admin/bookings" />
        <select name="boothId" required aria-label="Кабинка" className="adm-input sm:col-span-2"><option value="">Кабинка…</option>{booths.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</select>
        <input type="date" name="date" required aria-label="Дата" className="adm-input" /><input type="time" name="time" required defaultValue="10:00" aria-label="Начало" className="adm-input" />
        <select name="durationMin" aria-label="Длительность" defaultValue="720" className="adm-input">{[60, 120, 240, 480, 720, 1440].map((d) => <option key={d} value={d}>{d / 60} ч{d === 1440 ? " (сутки)" : ""}</option>)}</select>
        <input name="note" maxLength={200} placeholder="Причина (необязательно)" className="adm-input" />
        <button type="submit" className="btn btn-gold btn-sm sm:col-span-2">Закрыть кабинку</button>
      </form>
    </div>
  );
}
