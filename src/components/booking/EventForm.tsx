"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createEventBookingAction, hallBusyAction } from "@/lib/bookings/actions";
import type { EventPackage } from "@/lib/bookings/db";
import { formatTzs } from "@/lib/format";

const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Almaty" });
const pad = (n: number) => String(n).padStart(2, "0");
function hasPrepConflict(
  busy: { date: string; from: string; to: string }[],
  date: string,
  time: string,
  duration: number
) {
  const start = new Date(`${date}T${time}:00+05:00`).getTime();
  const end = start + duration * 60000;

  return busy.some((b) => {
    const oldStart = new Date(`${b.date}T${b.from}:00+05:00`).getTime();
    let oldEnd = new Date(`${b.date}T${b.to}:00+05:00`).getTime();

    if (oldEnd <= oldStart) oldEnd += 86400000;

    return oldStart < end + 7200000 && oldEnd > start - 7200000;
  });
}

export function EventForm({ packages, initialId }: { packages: EventPackage[]; initialId?: string }) {
  const router = useRouter();
  const [pkgId, setPkgId] = useState(packages.find((p) => p.id === initialId)?.id ?? packages[0]?.id ?? "");
  const pkg = packages.find((p) => p.id === pkgId);
  const t = today();
  const [ym, setYm] = useState({ y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) });
  const [busy, setBusy] = useState<{ date: string; from: string; to: string }[]>([]);
  const [date, setDate] = useState(""), [time, setTime] = useState("17:00"), [duration, setDuration] = useState(240), [guests, setGuests] = useState<number | "">(20);
  const [eventType, setEventType] = useState(""), [name, setName] = useState(""), [phone, setPhone] = useState(""), [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null), [pending, setPending] = useState(false);
  const sending = useRef(false);
  const key = useMemo(() => crypto.randomUUID(), []);

  useEffect(() => {
    if (!pkg?.hall_id) { setBusy([]); return; }
    let live = true;
    void hallBusyAction({ hallId: pkg.hall_id, year: ym.y, month: ym.m }).then((r) => { if (live) setBusy(r); });
    return () => { live = false; };
  }, [pkg?.hall_id, ym]);

  if (!packages.length || !pkg) return <p className="py-12 text-center text-milk/70">Заявки через сайт пока недоступны. Позвоните в ресторан.</p>;

  const busyDays = new Set(busy.map((b) => b.date));
  const first = new Date(Date.UTC(ym.y, ym.m - 1, 1)).getUTCDay();
  const offset = (first + 6) % 7;
  const days = new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate();
  const dayRanges = busy.filter((b) => b.date === date);
  const over = guests !== "" && guests > pkg.max_guests;
const prepConflict = Boolean(date && time && hasPrepConflict(busy, date, time, duration));  
const step = (d: number) => setYm((v) => { const n = v.m + d; return n < 1 ? { y: v.y - 1, m: 12 } : n > 12 ? { y: v.y + 1, m: 1 } : { y: v.y, m: n }; });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    if (!date) { setError("Выберите дату в календаре."); return; }
if (prepConflict) { setError("Между банкетами необходимо оставить 2 часа на подготовку зала."); return; }    
if (guests === "" || guests < 1) { setError("Укажите количество гостей."); return; }
    if (over) { setError(`Максимум гостей: ${pkg!.max_guests}.`); return; }
    sending.current = true; setPending(true); setError(null);
    const r = await createEventBookingAction({ packageId: pkgId, date, time, durationMin: duration, guests, name, phone, comment, eventType, idempotencyKey: key, website: "" });
    if (r.ok) { router.push(`/events/${r.id}`); return; }
    setError(r.error); setPending(false); sending.current = false;
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <div><label className="adm-label" htmlFor="e-pkg">Предложение</label>
        <select id="e-pkg" value={pkgId} onChange={(e) => { setPkgId(e.target.value); setDate(""); }} className="adm-input">
          {packages.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatTzs(p.price_per_person_tzs)} на человека{p.subtitle ? ` (${p.subtitle})` : ""}</option>)}
        </select></div>

      <div className="adm-card max-w-md p-4">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" className="btn btn-ghost btn-sm !px-3" onClick={() => step(-1)} aria-label="Предыдущий месяц">←</button>
          <p className="font-bold">{new Date(Date.UTC(ym.y, ym.m - 1, 1)).toLocaleDateString("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
          <button type="button" className="btn btn-ghost btn-sm !px-3" onClick={() => step(1)} aria-label="Следующий месяц">→</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-milk/50">{["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => <span key={d}>{d}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: offset }).map((_, i) => <span key={`e${i}`} />)}
          {Array.from({ length: days }).map((_, i) => {
            const iso = `${ym.y}-${pad(ym.m)}-${pad(i + 1)}`; const past = iso < t; const taken = busyDays.has(iso);
            return <button key={iso} type="button" disabled={past} onClick={() => setDate(iso)} aria-pressed={date === iso}
              className={`min-h-10 rounded-lg text-sm font-semibold disabled:opacity-30 ${date === iso ? "bg-gold text-ink" : taken ? "border border-gold/60 text-beige" : "bg-milk/5"}`}>{i + 1}</button>;
          })}
        </div>
        <p className="mt-3 text-xs text-milk/55">Даты с рамкой частично заняты: время занятости показано ниже после выбора дня.</p>
        {date && <p className="mt-2 text-sm">{date}: {dayRanges.length ? `занято ${dayRanges.map((r) => `${r.from}–${r.to}`).join(", ")}` : "свободно"}</p>}
      </div>

      <fieldset className="grid gap-3 sm:grid-cols-4">
        <legend className="sr-only">Время и гости</legend>
        <div><label className="adm-label" htmlFor="e-time">Начало</label><input id="e-time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="e-dur">Длительность</label><select id="e-dur" value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="adm-input">{[120, 180, 240, 300, 360, 480].map((d) => <option key={d} value={d}>{d / 60} ч</option>)}</select></div>
        <div><label className="adm-label" htmlFor="e-guests">Гостей (до {pkg.max_guests})</label><input id="e-guests" type="number" inputMode="numeric" min={1} max={pkg.max_guests} required value={guests} onChange={(e) => setGuests(e.target.value === "" ? "" : Number(e.target.value))} className="adm-input" />
          {over && <p className="adm-err">Не больше {pkg.max_guests} гостей.</p>}</div>
        <div><label className="adm-label" htmlFor="e-type">Тип мероприятия</label><input id="e-type" maxLength={80} value={eventType} onChange={(e) => setEventType(e.target.value)} className="adm-input" /></div>
      </fieldset>
      <p className="text-lg font-bold">Предварительная сумма: <span className="text-gold">{formatTzs(pkg.price_per_person_tzs * (over || guests === "" ? 0 : guests))}</span> <span className="text-sm font-normal text-milk/55">({formatTzs(pkg.price_per_person_tzs)} × {guests})</span></p>

      <div className="adm-card grid gap-3 p-5 sm:grid-cols-2">
        <div><label className="adm-label" htmlFor="e-name">Имя *</label><input id="e-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="e-phone">Телефон *</label><input id="e-phone" type="tel" inputMode="tel" required placeholder="+7 777 123 45 67" value={phone} onChange={(e) => setPhone(e.target.value)} className="adm-input" /></div>
        <div className="sm:col-span-2"><label className="adm-label" htmlFor="e-comment">Комментарий</label><textarea id="e-comment" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} className="adm-input" /></div>
        {error && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200 sm:col-span-2">{error}</p>}
{prepConflict && <p className="adm-err sm:col-span-2">Между банкетами необходимо оставить 2 часа на подготовку зала.</p>}
        <button type="submit" disabled={pending || over || prepConflict} className="btn btn-gold sm:col-span-2 disabled:opacity-50">{pending ? "Отправляем…" : `Забронировать ${pkg.kind === "banquet" ? "банкет" : "садақа"}`}</button>
        <p className="text-xs text-milk/50 sm:col-span-2">Заявка сохраняется как «ожидает подтверждения». Предоплата на сайте не принимается.</p>
      </div>
    </form>
  );
}
