import Link from "next/link";
import { BlockForm, EventCard, TableBookingCard, type EventRow, type TableRow } from "@/components/admin/BookingBits";
import { Flash } from "@/components/admin/Flash";
import { requirePermission } from "@/lib/auth/guard";
import { almatyDate } from "@/lib/bookings/time";
import { query } from "@/lib/db";
import { setEventHallAvailabilityAction } from "@/lib/admin/venue-actions";

export const dynamic = "force-dynamic";
const pad = (n: number) => String(n).padStart(2, "0");

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string; day?: string; m?: string; e?: string }> }) {
  await requirePermission("bookings.manage");
  const sp = await searchParams;
  const today = almatyDate(new Date());
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.day ?? "") ? sp.day! : null;
  const [y, m] = month.split("-").map(Number);
  const from = `${month}-01`;
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`, next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;

  const counts = (table: string) => query<{ d: string; n: number }>(
    `SELECT to_char(starts_at AT TIME ZONE 'Asia/Almaty', 'YYYY-MM-DD') AS d, count(*)::int AS n FROM ${table}
     WHERE status IN ('pending','confirmed','blocked') AND (starts_at AT TIME ZONE 'Asia/Almaty')::date >= $1::date AND (starts_at AT TIME ZONE 'Asia/Almaty')::date < ($1::date + interval '1 month')
     GROUP BY 1`, [from]);
  const [tc, ec, halls] = await Promise.all([counts("table_bookings"), counts("event_bookings"), query<{ id: string; label: string }>("SELECT id, name AS label FROM event_halls ORDER BY name")]);
  const eventHall = (await query<{ id: string; name: string; is_available: boolean }>("SELECT h.id, h.name, h.is_available FROM event_halls h WHERE h.id = (SELECT hall_id FROM banquet_packages WHERE kind = 'banquet' AND hall_id IS NOT NULL ORDER BY sort_order LIMIT 1)") )[0] ?? null;
  const t = new Map(tc.map((r) => [r.d, r.n])), e = new Map(ec.map((r) => [r.d, r.n]));

  let dayTables: TableRow[] = [], dayEvents: EventRow[] = [];
  if (day) {
    [dayTables, dayEvents] = await Promise.all([
      query<TableRow>(`SELECT b.id, b.status, z.name AS zone_name, bo.name AS booth_name, b.guests, b.customer_name, b.phone, b.comment, b.starts_at, b.ends_at
        FROM table_bookings b JOIN zones z ON z.id = b.zone_id LEFT JOIN booths bo ON bo.id = b.booth_id
        WHERE (b.starts_at AT TIME ZONE 'Asia/Almaty')::date = $1::date AND b.status IN ('pending','confirmed','blocked','completed') ORDER BY b.starts_at`, [day]),
      query<EventRow>(`SELECT e.id, e.kind, e.status, e.package_name, e.guests, e.estimated_total_tzs, e.customer_name, e.phone, e.comment, e.event_type, e.starts_at, e.ends_at, h.name AS hall_name
        FROM event_bookings e JOIN event_halls h ON h.id = e.hall_id
        WHERE (e.starts_at AT TIME ZONE 'Asia/Almaty')::date = $1::date AND e.status IN ('pending','confirmed','blocked','completed') ORDER BY e.starts_at`, [day]),
    ]);
  }
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const back = `/admin/calendar?month=${month}${day ? `&day=${day}` : ""}`;

  return (
    <div className="max-w-3xl">
      <h1 className="h2 mb-2">Календарь занятости</h1>
      <p className="lead mb-6">Банкеты, садақа и бронирование кабинок. Нажмите на день, чтобы увидеть заявки и управлять ими.</p>
      <Flash m={sp.m} e={sp.e} />
      <div className="adm-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <Link href={`/admin/calendar?month=${prev}`} className="btn btn-ghost btn-sm !px-3" aria-label="Предыдущий месяц">←</Link>
          <p className="font-bold capitalize">{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
          <Link href={`/admin/calendar?month=${next}`} className="btn btn-ghost btn-sm !px-3" aria-label="Следующий месяц">→</Link>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-milk/50">{["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => <span key={d}>{d}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: offset }).map((_, i) => <span key={`o${i}`} />)}
          {Array.from({ length: days }).map((_, i) => {
            const iso = `${month}-${pad(i + 1)}`; const tn = t.get(iso) ?? 0, en = e.get(iso) ?? 0;
            return (
              <Link key={iso} href={`/admin/calendar?month=${month}&day=${iso}`} aria-label={`${iso}: кабинки ${tn}, банкеты и садақа ${en}`}
                className={`flex min-h-14 flex-col items-center justify-center rounded-lg text-sm font-semibold ${day === iso ? "bg-gold text-ink" : iso === today ? "border border-gold" : "bg-milk/5"}`}>
                {i + 1}
                {(tn > 0 || en > 0) && <span className={`text-[10px] font-medium ${day === iso ? "text-ink/70" : "text-beige"}`}>{tn ? `К${tn}` : ""}{tn && en ? " " : ""}{en ? `Б${en}` : ""}</span>}
              </Link>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-milk/50">К — кабинки, Б — банкеты и садақа (включая закрытое время).</p>
      </div>

      {day && (
        <section className="mt-8"><h2 className="mb-3 text-lg font-bold">{day}</h2>
          {dayTables.length + dayEvents.length === 0 && <p className="text-sm text-milk/60">На этот день записей нет.</p>}
          <ul className="space-y-2">{dayEvents.map((x) => <EventCard key={x.id} e={x} back={back} />)}{dayTables.map((x) => <TableBookingCard key={x.id} b={x} back={back} />)}</ul></section>
      )}

      <section className="mt-10"><h2 className="mb-3 text-lg font-bold">Доступность банкетного зала</h2>
        {eventHall ? <form action={setEventHallAvailabilityAction} className="adm-card flex flex-wrap items-center justify-between gap-3 p-4">
          <input type="hidden" name="id" value={eventHall.id} />
          <input type="hidden" name="available" value={eventHall.is_available ? "false" : "true"} />
          <div><p className="font-semibold">{eventHall.name}</p><p className="text-sm text-milk/60">Банкет и садақа управляются вместе.</p><p className="mt-1 text-sm">{eventHall.is_available ? "Приём заявок открыт" : "Приём заявок закрыт"}</p></div>
          <button type="submit" className={eventHall.is_available ? "btn btn-ghost btn-sm" : "btn btn-gold btn-sm"}>{eventHall.is_available ? "Закрыть оба направления" : "Открыть оба направления"}</button>
        </form> : <p className="text-sm text-milk/60">Общий зал не найден.</p>}
        <div className="mt-5"><h3 className="mb-2 font-semibold">Закрыть отдельное время</h3><BlockForm kind="event" targets={halls} back={back} /></div>
      </section>
    </div>
  );
}
