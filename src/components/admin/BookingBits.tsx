import { ConfirmButton } from "@/app/admin/(panel)/users/ConfirmButton";
import { BOOKING_LABEL, bookingNext } from "@/lib/bookings/status";
import { fmtRangeRu } from "@/lib/bookings/time";
import { formatTzs } from "@/lib/format";
import { createBlockAction, deleteBlockAction, setBookingStatusAction } from "@/lib/admin/venue-actions";

export function StatusButtons({ kind, id, status, back }: { kind: "table" | "event"; id: string; status: string; back: string }) {
  const next = bookingNext(status);
  if (!next.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {next.map((to) => (
        <form key={to} action={setBookingStatusAction}>
          <input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="to" value={to} /><input type="hidden" name="back" value={back} />
          {to === "cancelled" || to === "rejected"
            ? <ConfirmButton message={to === "rejected" ? "Отклонить заявку?" : "Отменить бронирование?"} className="btn btn-ghost btn-danger btn-sm">{BOOKING_LABEL[to]}</ConfirmButton>
            : <button type="submit" className="btn btn-gold btn-sm">{to === "confirmed" ? "Подтвердить" : BOOKING_LABEL[to]}</button>}
        </form>
      ))}
    </div>
  );
}

const pill = (s: string) => `pill ${s === "confirmed" ? "pill-published" : s === "pending" ? "" : "pill-hidden"}`;

export interface TableRow { id: string; status: string; zone_name: string; booth_name: string | null; guests: number | null; customer_name: string | null; phone: string | null; comment: string | null; starts_at: Date; ends_at: Date }
export function TableBookingCard({ b, back }: { b: TableRow; back: string }) {
  return (
    <li className="adm-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-bold">{fmtRangeRu(b.starts_at, b.ends_at)}</p><span className={pill(b.status)}>{BOOKING_LABEL[b.status]}</span>
      </div>
      <p className="mt-1 text-sm">{b.zone_name}{b.booth_name ? `, ${b.booth_name}` : ""}</p>
      {b.status === "blocked"
        ? <p className="text-sm text-milk/60">{b.comment ?? "Закрыто администратором"}</p>
        : <p className="text-sm text-milk/70">{b.customer_name}, <a className="underline" href={`tel:${b.phone}`}>{b.phone}</a> · гостей: {b.guests}{b.comment ? ` · ${b.comment}` : ""}</p>}
      {b.status === "blocked"
        ? <form action={deleteBlockAction} className="mt-2"><input type="hidden" name="id" value={b.id} /><input type="hidden" name="kind" value="table" /><input type="hidden" name="back" value={back} /><button type="submit" className="btn btn-ghost btn-sm">Открыть время</button></form>
        : <StatusButtons kind="table" id={b.id} status={b.status} back={back} />}
    </li>
  );
}

export interface EventRow { id: string; kind: "banquet" | "sadaqa"; status: string; package_name: string | null; guests: number | null; estimated_total_tzs: number | null; customer_name: string | null; phone: string | null; comment: string | null; event_type: string | null; starts_at: Date; ends_at: Date; hall_name: string }
export function EventCard({ e, back }: { e: EventRow; back: string }) {
  return (
    <li className="adm-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-bold">{fmtRangeRu(e.starts_at, e.ends_at)}</p><span className={pill(e.status)}>{BOOKING_LABEL[e.status]}</span>
      </div>
      <p className="mt-1 text-sm">{e.hall_name}{e.package_name ? ` · ${e.package_name}` : ""}</p>
      {e.status === "blocked"
        ? <p className="text-sm text-milk/60">{e.comment ?? "Зал закрыт администратором"}</p>
        : <p className="text-sm text-milk/70">{e.customer_name}, <a className="underline" href={`tel:${e.phone}`}>{e.phone}</a> · гостей: {e.guests} · {formatTzs(e.estimated_total_tzs ?? 0)}{e.event_type ? ` · ${e.event_type}` : ""}{e.comment ? ` · ${e.comment}` : ""}</p>}
      {e.status === "blocked"
        ? <form action={deleteBlockAction} className="mt-2"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="kind" value="event" /><input type="hidden" name="back" value={back} /><button type="submit" className="btn btn-ghost btn-sm">Открыть время</button></form>
        : <StatusButtons kind="event" id={e.id} status={e.status} back={back} />}
    </li>
  );
}

export function BlockForm({ kind, targets, back }: { kind: "table" | "event"; targets: { id: string; label: string }[]; back: string }) {
  return (
    <form action={createBlockAction} className="adm-card grid gap-3 p-4 sm:grid-cols-2">
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="back" value={back} />
      <select name="target" required aria-label="Что закрыть" className="adm-input sm:col-span-2"><option value="">Что закрыть…</option>{targets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
      <input type="date" name="date" required aria-label="Дата" className="adm-input" /><input type="time" name="time" required defaultValue="10:00" aria-label="Начало" className="adm-input" />
      <select name="durationMin" aria-label="Длительность" defaultValue="720" className="adm-input">{[60, 120, 240, 480, 720, 1440].map((d) => <option key={d} value={d}>{d / 60} ч{d === 1440 ? " (сутки)" : ""}</option>)}</select>
      <input name="note" maxLength={200} placeholder="Причина (необязательно)" className="adm-input" />
      <button type="submit" className="btn btn-gold btn-sm sm:col-span-2">Закрыть время</button>
    </form>
  );
}
