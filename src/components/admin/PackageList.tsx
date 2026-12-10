import Link from "next/link";
import { EventCard, type EventRow } from "@/components/admin/BookingBits";
import { Flash } from "@/components/admin/Flash";
import { requirePermission } from "@/lib/auth/guard";
import { saveHallAction } from "@/lib/admin/venue-actions";
import { query } from "@/lib/db";
import { formatTzs } from "@/lib/format";

export async function PackageList({ kind, sp }: { kind: "banquet" | "sadaqa"; sp: { m?: string; e?: string } }) {
  await requirePermission("bookings.manage");
  const back = kind === "banquet" ? "/admin/banquets" : "/admin/sadaqa";
  const [pkgs, halls, reqs] = await Promise.all([
    query<{ id: string; name: string; subtitle: string | null; price_per_person_tzs: number; max_guests: number; status: string }>("SELECT id, name, subtitle, price_per_person_tzs, max_guests, status FROM banquet_packages WHERE kind = $1 ORDER BY sort_order", [kind]),
    query<{ id: string; name: string; capacity: number | null; is_available: boolean }>("SELECT h.id, h.name, h.capacity, h.is_available FROM event_halls h WHERE h.id IN (SELECT hall_id FROM banquet_packages WHERE kind = $1 AND hall_id IS NOT NULL) ORDER BY h.name", [kind]),
    query<EventRow>(
      `SELECT e.id, e.kind, e.status, e.package_name, e.guests, e.estimated_total_tzs, e.customer_name, e.phone, e.comment, e.event_type, e.starts_at, e.ends_at, h.name AS hall_name
       FROM event_bookings e JOIN event_halls h ON h.id = e.hall_id WHERE e.kind = $1 AND e.ends_at > now() - interval '30 days' AND e.status <> 'blocked' ORDER BY e.starts_at DESC LIMIT 100`, [kind]),
  ]);
  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="h2">{kind === "banquet" ? "Банкетные предложения" : "Садақа"}</h1>
        <Link href={`/admin/packages/new?kind=${kind}`} className="btn btn-gold btn-sm">Добавить предложение</Link></div>
      <Flash m={sp.m} e={sp.e} />
      <ul className="space-y-2">
        {pkgs.map((p) => (
          <li key={p.id}><Link href={`/admin/packages/${p.id}`} className="adm-card flex items-center justify-between gap-3 p-4 hover:border-gold/60">
            <span><b>{p.name}</b> {p.subtitle && <span className="text-sm text-milk/60">· {p.subtitle}</span>}<span className="block text-sm text-gold">{formatTzs(p.price_per_person_tzs)} на человека · до {p.max_guests} гостей</span></span>
            <span className={`pill pill-${p.status}`}>{p.status === "published" ? "Опубликовано" : p.status === "draft" ? "Черновик" : "Скрыто"}</span>
          </Link></li>))}
      </ul>
      <p className="mt-2 text-xs text-milk/50">Предложения не удаляются: ненужное можно скрыть.</p>

      {halls.length > 0 && (
        <section className="mt-8"><h2 className="mb-2 text-lg font-bold">Зал</h2><p className="mb-2 text-sm text-milk/60">Название зала можно изменить. Если банкет и садақа проводятся в одном зале, выберите один и тот же зал в каждом предложении.</p>
          {halls.map((h) => (
            <form key={h.id} action={saveHallAction} className="adm-card mb-2 flex flex-wrap items-center gap-3 p-3">
              <input type="hidden" name="id" value={h.id} /><input type="hidden" name="back" value={back} />
              <input name="name" defaultValue={h.name} maxLength={80} aria-label="Название зала" className="adm-input !w-auto flex-1" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_available" defaultChecked={h.is_available} className="adm-check" />Принимает заявки</label>
              <button type="submit" className="btn btn-ghost btn-sm">Сохранить</button>
            </form>))}
        </section>
      )}

      <h2 className="mb-3 mt-10 text-lg font-bold">Заявки</h2>
      {reqs.length ? <ul className="space-y-2">{reqs.map((e) => <EventCard key={e.id} e={e} back={back} />)}</ul> : <p className="text-sm text-milk/60">Заявок пока нет.</p>}
    </div>
  );
}
