"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { PhotoDialog } from "./PhotoDialog";
import { SmartImage } from "@/components/site/SmartImage";
import { createTableBookingAction, getAvailabilityAction } from "@/lib/bookings/actions";
import type { PhotoRef, PublicZone } from "@/lib/bookings/db";

const DURATIONS = [60, 90, 120, 180, 240, 300, 360];
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Almaty" });

export function BookingForm({ zones, open }: { zones: PublicZone[]; open: boolean }) {
  const router = useRouter();
  const [busyByZone, setBusyByZone] = useState<Record<string, string[]> | null>(null);
  const [date, setDate] = useState(""), [time, setTime] = useState("19:00"), [duration, setDuration] = useState(120), [guests, setGuests] = useState(2);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [photos, setPhotos] = useState<{ title: string; images: PhotoRef[] } | null>(null);
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const key = useMemo(() => crypto.randomUUID(), []);
  const resources = zones.flatMap((z) => z.booths.map((b) => ({ ...b, zoneId: z.id, name: b.number ? `${b.name} (№${b.number})` : b.name, closed: !b.isAvailable })));

  useEffect(() => {
    setSelected(null);
    setBusyByZone(null);
    setCheckError(null);
    if (!date || !time) return;
    let live = true;
    void Promise.all(zones.filter((z) => z.booths.length > 0).map(async (z) => {
      const r = await getAvailabilityAction({ zoneId: z.id, date, time, durationMin: duration });
      if ("error" in r) throw new Error(r.error);
      return [z.id, r.busy] as const;
    })).then((results) => {
      if (live) setBusyByZone(Object.fromEntries(results));
    }).catch((e) => {
      if (live) {
        setCheckError(e instanceof Error ? e.message : "Не удалось проверить доступность.");
        setBusyByZone(null);
      }
    });
    return () => { live = false; };
  }, [date, time, duration, zones]);

  if (!zones.length || !resources.length) return <p className="py-12 text-center text-milk/70">Кабинки для бронирования пока недоступны. Позвоните в ресторан.</p>;

  const stateOf = (r: (typeof resources)[number]) =>
    r.closed ? "closed" : r.capacity && guests > r.capacity ? "small" : busyByZone === null ? "unknown" : (busyByZone[r.zoneId] ?? []).includes(r.id) ? "busy" : "free";
  const LABEL = { closed: "Недоступно", small: "Мало мест", unknown: "Выберите дату", busy: "Занято", free: "Свободно" } as const;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    if (!selected) { setError("Выберите свободную кабинку."); return; }
    const selectedResource = resources.find((r) => r.id === selected);
    if (!selectedResource) { setError("Кабинка не найдена. Выберите другую."); return; }
    sending.current = true; setPending(true); setError(null);
    const r = await createTableBookingAction({ zoneId: selectedResource.zoneId, boothId: selected, date, time, durationMin: duration, guests, name, phone, comment, idempotencyKey: key, website: "" });
    if (r.ok) { router.push(`/booking/${r.id}`); return; }
    setError(r.error); setPending(false); sending.current = false;
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      {!open && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">Ресторан временно закрыт: бронирование недоступно.</p>}
      <fieldset className="grid gap-3 sm:grid-cols-4">
        <legend className="sr-only">Дата и время</legend>
        <div><label className="adm-label" htmlFor="b-date">Дата</label><input id="b-date" type="date" required min={today()} value={date} onChange={(e) => setDate(e.target.value)} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="b-time">Начало</label><input id="b-time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="b-dur">Длительность</label>
          <select id="b-dur" value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="adm-input">{DURATIONS.map((d) => <option key={d} value={d}>{d / 60} ч</option>)}</select></div>
        <div><label className="adm-label" htmlFor="b-guests">Гостей</label><input id="b-guests" type="number" inputMode="numeric" min={1} max={200} required value={guests} onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))} className="adm-input" /></div>
      </fieldset>
      {checkError && <p role="alert" className="text-sm text-red-200">{checkError}</p>}

      <div>
        <h2 className="mb-3 text-lg font-bold">Выберите кабинку</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {resources.map((r) => {
            const st = stateOf(r); const can = st === "free"; const on = selected === r.id;
            return (
              <li key={r.id} className={`adm-card flex gap-3 p-3 ${on ? "border-gold" : ""} ${can ? "" : "opacity-60"}`}>
                <button type="button" className="menu-card-thumb !size-20 shrink-0" aria-label={`Фото: ${r.name}`} onClick={() => r.images.length && setPhotos({ title: r.name, images: r.images })}>
                  <SmartImage src={r.images[0]?.url ?? null} alt="" sizes="80px" label="C" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{r.name}</p>
                  <p className="text-sm text-milk/60">{r.capacity ? `До ${r.capacity} гостей` : "Вместимость уточняется"}{r.images.length > 1 ? ` · фото: ${r.images.length}` : ""}</p>
                    <p className="mt-1 text-sm text-beige">Вход — {r.entry_fee_tzs.toLocaleString("ru-RU")} ₸. Оплачивается отдельно.</p>
                  {r.description && <p className="line-clamp-2 text-sm text-milk/60">{r.description}</p>}
                  <p className="mt-1 flex items-center justify-between gap-2">
                    <span className={`pill ${st === "free" ? "pill-published" : "pill-hidden"}`}>{LABEL[st]}</span>
                    <button type="button" disabled={!can || !open} onClick={() => setSelected(r.id)} className="btn btn-gold btn-sm disabled:opacity-40">{on ? "Выбрано ✓" : "Выбрать"}</button>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="adm-card grid gap-3 p-5 sm:grid-cols-2">
        <div><label className="adm-label" htmlFor="b-name">Имя *</label><input id="b-name" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="b-phone">Телефон *</label><input id="b-phone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="+7 777 123 45 67" value={phone} onChange={(e) => setPhone(e.target.value)} className="adm-input" /></div>
        <div className="sm:col-span-2"><label className="adm-label" htmlFor="b-comment">Комментарий</label><textarea id="b-comment" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} className="adm-input" /></div>
        {error && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200 sm:col-span-2">{error}</p>}
        <button type="submit" disabled={pending || !open} className="btn btn-gold sm:col-span-2 disabled:opacity-50">{pending ? "Сохраняем…" : "Забронировать"}</button>
        <p className="text-xs text-milk/50 sm:col-span-2">Заявка сохраняется как «ожидает подтверждения». Бронь считается подтверждённой, только когда ресторан подтвердит её. Предоплата не требуется.</p>
      </div>
      <PhotoDialog title={photos?.title ?? ""} images={photos?.images ?? null} onClose={() => setPhotos(null)} />
    </form>
  );
}
