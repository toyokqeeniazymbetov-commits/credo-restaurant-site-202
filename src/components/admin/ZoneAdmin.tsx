import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/Flash";
import { PhotoManager } from "@/components/admin/PhotoManager";
import { TableBookingCard, type TableRow } from "@/components/admin/BookingBits";
import { requirePermission } from "@/lib/auth/guard";
import { listPhotos } from "@/lib/admin/photos-db";
import { saveZoneAction, setHallTableAvailabilityAction } from "@/lib/admin/venue-actions";
import { query } from "@/lib/db";

interface Zone { id: string; name: string; description: string | null; capacity: number | null; is_available: boolean }
interface Booth { id: string; name: string; number: string | null; capacity: number; is_available: boolean; is_active: boolean }
interface HallSettings { table_count: number; guests_per_table: number }
interface HallTable { id: string; table_number: number; is_available: boolean; is_active: boolean }

/** Общая страница управления этажом или балконом. */
export async function ZoneAdmin({ slug, sp }: { slug: string; sp: { m?: string; e?: string } }) {
  await requirePermission("bookings.manage");
  const zone = (await query<Zone>("SELECT id, name, description, capacity, is_available FROM zones WHERE slug = $1", [slug]))[0];
  if (!zone) notFound();
  const [booths, photos, hallSettings, hallTables, upcoming] = await Promise.all([
    query<Booth>("SELECT id, name, number, capacity, is_available, is_active FROM booths WHERE zone_id = $1 ORDER BY sort_order, name", [zone.id]),
    listPhotos("zone", zone.id),
    slug === "first-floor"
      ? query<HallSettings>("SELECT table_count, guests_per_table FROM hall_settings WHERE zone_id=$1", [zone.id])
      : Promise.resolve([] as HallSettings[]),
    slug === "first-floor"
      ? query<HallTable>("SELECT id, table_number, is_available, is_active FROM hall_tables WHERE zone_id=$1 ORDER BY table_number", [zone.id])
      : Promise.resolve([] as HallTable[]),
    query<TableRow>(
      `SELECT b.id, b.status, z.name AS zone_name, bo.name AS booth_name, b.guests, b.customer_name, b.phone, b.comment, b.starts_at, b.ends_at
       FROM table_bookings b JOIN zones z ON z.id = b.zone_id LEFT JOIN booths bo ON bo.id = b.booth_id
       WHERE b.zone_id = $1 AND b.ends_at > now() AND b.status IN ('pending','confirmed','blocked') ORDER BY b.starts_at LIMIT 20`, [zone.id]),
  ]);
  const back = `/admin/${slug}`;
  return (
    <div className="max-w-3xl">
      <h1 className="h2 mb-6">{zone.name}</h1>
      <Flash m={sp.m} e={sp.e} />
      <form action={saveZoneAction} className="adm-card space-y-4 p-5">
        <input type="hidden" name="id" value={zone.id} /><input type="hidden" name="back" value={back} />
        <div><label className="adm-label" htmlFor="z-desc">Описание</label><textarea id="z-desc" name="description" maxLength={1000} defaultValue={zone.description ?? ""} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="z-cap">Вместимость (для зоны без кабинок, например балкона)</label><input id="z-cap" name="capacity" inputMode="numeric" defaultValue={zone.capacity ?? ""} className="adm-input" /></div>
        {slug === "first-floor" && (
          <div className="rounded-xl border border-gold/25 bg-black/20 p-4 space-y-3">
            <h2 className="font-bold">Общий зал — настройки столов</h2>
            <div>
              <label className="adm-label" htmlFor="hall-table-count">Количество столов</label>
              <input id="hall-table-count" name="table_count" type="number" min="1" max="100" required defaultValue={hallSettings[0]?.table_count ?? 8} className="adm-input" />
            </div>
            <div>
              <label className="adm-label" htmlFor="hall-guests-per-table">Максимум гостей за одним столом</label>
              <input id="hall-guests-per-table" name="guests_per_table" type="number" min="1" max="100" required defaultValue={hallSettings[0]?.guests_per_table ?? 5} className="adm-input" />
            </div>
            <p className="text-xs text-milk/55">При уменьшении количества столов столы с будущими активными бронированиями отключить нельзя. История бронирований сохраняется.</p>
          </div>
        )}
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="is_available" defaultChecked={zone.is_available} className="adm-check" />Доступна для бронирования на сайте</label>
        <button type="submit" className="btn btn-gold btn-sm">Сохранить</button>
      </form>

      {slug === "first-floor" && (
        <section className="adm-card mt-6 p-5">
          <h2 className="mb-3 font-bold">Доступность отдельных столов</h2>
          <p className="mb-4 text-sm text-milk/60">Закрытый стол нельзя выбрать при новом бронировании. Существующие брони сохраняются.</p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {hallTables.map((table) => (
              <li key={table.id} className="rounded-lg border border-white/10 p-3">
                <b>Стол №{table.table_number}</b>
                <p className="mb-2 text-xs text-milk/55">{!table.is_active ? "Отключён" : table.is_available ? "Доступен" : "Закрыт"}</p>
                {table.is_active && (
                  <form action={setHallTableAvailabilityAction}>
                    <input type="hidden" name="id" value={table.id} />
                    <button type="submit" name="is_available" value={table.is_available ? "" : "on"} className="btn btn-sm w-full">
                      {table.is_available ? "Закрыть" : "Открыть"}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="adm-card mt-6 p-5"><h2 className="mb-3 font-bold">Фотографии</h2>
        <PhotoManager kind="zone" targetId={zone.id} photos={photos} storageReady={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} /></section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">Кабинки</h2><Link href={`/admin/booths/new?zone=${slug}`} className="btn btn-gold btn-sm">Добавить кабинку</Link></div>
        {booths.length === 0 ? <p className="adm-card p-5 text-sm text-milk/65">Кабинок пока нет. Если кабинок нет совсем (как на балконе), бронируется вся зона целиком.</p> : (
          <ul className="space-y-2">{booths.map((b) => (
            <li key={b.id}><Link href={`/admin/booths/${b.id}`} className="adm-card flex items-center justify-between gap-3 p-3 hover:border-gold/60">
              <span><b>{b.name}</b>{b.number ? ` (№${b.number})` : ""}<span className="block text-sm text-milk/55">до {b.capacity} гостей</span></span>
              <span className={`pill ${b.is_active && b.is_available ? "pill-published" : "pill-hidden"}`}>{!b.is_active ? "Отключена" : b.is_available ? "Доступна" : "Закрыта"}</span>
            </Link></li>))}</ul>
        )}
      </section>

      <section className="mt-8"><h2 className="mb-3 text-lg font-bold">Ближайшие бронирования</h2>
        {upcoming.length ? <ul className="space-y-2">{upcoming.map((b) => <TableBookingCard key={b.id} b={b} back={back} />)}</ul> : <p className="text-sm text-milk/60">Предстоящих бронирований нет.</p>}
        <Link href="/admin/bookings" className="mt-3 inline-block text-sm underline">Все бронирования и закрытие времени</Link></section>
    </div>
  );
}
