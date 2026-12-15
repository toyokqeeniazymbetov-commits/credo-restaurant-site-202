"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { PhotoDialog } from "./PhotoDialog";
import { SmartImage } from "@/components/site/SmartImage";
import { createTableBookingAction, getAvailabilityAction } from "@/lib/bookings/actions";
import type { PhotoRef, PublicZone } from "@/lib/bookings/db";

const DURATIONS = [60, 90, 120, 180, 240, 300, 360];
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Almaty" });

type Availability = { busy: string[]; busyTables: string[] };

export function BookingForm({ zones, open }: { zones: PublicZone[]; open: boolean }) {
  const router = useRouter();
  const [busyByZone, setBusyByZone] = useState<Record<string, Availability> | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("19:00");
  const [duration, setDuration] = useState(120);
  const [guests, setGuests] = useState(2);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedHallZone, setSelectedHallZone] = useState<string | null>(null);
  const [selectedHallTables, setSelectedHallTables] = useState<string[]>([]);
  const [photos, setPhotos] = useState<{ title: string; images: PhotoRef[] } | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const key = useMemo(() => crypto.randomUUID(), []);

  const resources = zones.flatMap((z) =>
    z.booths.map((b) => ({
      ...b,
      zoneId: z.id,
      name: b.number ? `${b.name} (№${b.number})` : b.name,
      closed: !b.isAvailable,
    }))
  );

  useEffect(() => {
    setSelected(null);
    setSelectedHallZone(null);
    setSelectedHallTables([]);
    setBusyByZone(null);
    setCheckError(null);
    if (!date || !time) return;

    let live = true;
    void Promise.all(
      zones.filter((z) => z.booths.length > 0 || z.hall).map(async (z) => {
        const r = await getAvailabilityAction({
          zoneId: z.id,
          date,
          time,
          durationMin: duration,
        });
        if ("error" in r) throw new Error(r.error);
        return [z.id, { busy: r.busy, busyTables: r.busyTables }] as const;
      })
    ).then((results) => {
      if (live) setBusyByZone(Object.fromEntries(results));
    }).catch((e) => {
      if (live) {
        setCheckError(e instanceof Error ? e.message : "Не удалось проверить доступность.");
        setBusyByZone(null);
      }
    });

    return () => { live = false; };
  }, [date, time, duration, zones]);

  const stateOf = (r: (typeof resources)[number]) =>
    r.closed ? "closed" :
    r.capacity && guests > r.capacity ? "small" :
    busyByZone === null ? "unknown" :
    (busyByZone[r.zoneId]?.busy ?? []).includes(r.id) ? "busy" : "free";

  const LABEL = {
    closed: "Недоступно",
    small: "Мало мест",
    unknown: "Выберите дату",
    busy: "Занято",
    free: "Свободно",
  } as const;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current) return;

    const hallZone = zones.find((z) => z.id === selectedHallZone);
    const selectedResource = resources.find((r) => r.id === selected);

    if (selectedHallZone && hallZone?.hall) {
      const minimum = Math.ceil(guests / hallZone.hall.guestsPerTable);
      if (selectedHallTables.length < minimum) {
        setError(`Для ${guests} гостей необходимо выбрать минимум ${minimum} стол(а).`);
        return;
      }
      if (busyByZone === null) {
        setError("Сначала дождитесь проверки доступности столов.");
        return;
      }
      if (selectedHallTables.some((id) =>
        !hallZone.hall!.tables.some((t) => t.id === id && t.is_available) ||
        busyByZone[hallZone.id]?.busyTables.includes(id)
      )) {
        setError("Один из выбранных столов уже недоступен. Обновите выбор.");
        return;
      }
    } else if (!selectedResource) {
      setError("Выберите свободную кабинку или столы общего зала.");
      return;
    }

    if (selectedResource && stateOf(selectedResource) !== "free") {
      setError("Эта кабинка сейчас недоступна. Выберите другую.");
      return;
    }

    sending.current = true;
    setPending(true);
    setError(null);

    const r = await createTableBookingAction({
      zoneId: selectedHallZone ?? selectedResource!.zoneId,
      boothId: selectedHallZone ? null : selected,
      hallTableIds: selectedHallZone ? selectedHallTables : [],
      date,
      time,
      durationMin: duration,
      guests,
      name,
      phone,
      comment,
      idempotencyKey: key,
      website: "",
    });

    if (r.ok) {
      router.push(`/booking/${r.id}`);
      return;
    }
    setError(r.error);
    setPending(false);
    sending.current = false;
  }

  if (!zones.length || (!resources.length && !zones.some((z) => z.hall))) {
    return <p className="py-12 text-center text-milk/70">Места для бронирования пока недоступны. Позвоните в ресторан.</p>;
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      {!open && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">Ресторан временно закрыт: бронирование недоступно.</p>}

      <fieldset className="grid gap-3 sm:grid-cols-4">
        <legend className="sr-only">Дата и время</legend>
        <div>
          <label className="adm-label" htmlFor="b-date">Дата</label>
          <input id="b-date" type="date" required min={today()} value={date} onChange={(e) => setDate(e.target.value)} className="adm-input" />
        </div>
        <div>
          <label className="adm-label" htmlFor="b-time">Начало</label>
          <input id="b-time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="adm-input" />
        </div>
        <div>
          <label className="adm-label" htmlFor="b-dur">Длительность</label>
          <select id="b-dur" value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="adm-input">
            {DURATIONS.map((d) => <option key={d} value={d}>{d / 60} ч</option>)}
          </select>
        </div>
        <div>
          <label className="adm-label" htmlFor="b-guests">Гостей</label>
          <input id="b-guests" type="number" inputMode="numeric" min={1} max={200} required value={guests} onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))} className="adm-input" />
        </div>
      </fieldset>

      {checkError && <p role="alert" className="text-sm text-red-200">{checkError}</p>}

      <div className="space-y-6">
        <h2 className="text-lg font-bold">Выберите место</h2>

        {zones.filter((z) => z.hall).map((z) => {
          const hall = z.hall!;
          const availability = busyByZone?.[z.id];
          const minimum = Math.ceil(guests / hall.guestsPerTable);
          const chosen = selectedHallZone === z.id;

          return (
            <section key={z.id} className={`adm-card space-y-4 p-4 ${chosen ? "border-gold" : ""}`}>
              <div className="flex gap-3">
                <button type="button" className="menu-card-thumb !size-20 shrink-0" aria-label={`Фото: ${z.name}`} onClick={() => z.images.length && setPhotos({ title: z.name, images: z.images })}>
                  <SmartImage src={z.images[0]?.url ?? null} alt="" sizes="80px" label="C" />
                </button>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold">Первый этаж — общий зал</h3>
                  <p className="text-sm text-milk/60">{hall.tableCount} столов · до {hall.guestsPerTable} гостей за столом</p>
                  <p className="text-sm text-milk/60">Для {guests} гостей нужно выбрать минимум {minimum} стол(а).</p>
                  {z.description && <p className="mt-1 text-sm text-milk/60">{z.description}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {hall.tables.map((table) => {
                  const busy = availability?.busyTables.includes(table.id) ?? false;
                  const free = table.is_available && availability !== undefined && !busy;
                  const active = selectedHallTables.includes(table.id);
                  const status = !table.is_available ? "Недоступен" : availability === undefined ? "Проверка…" : busy ? "Занят" : "Свободен";

                  return (
                    <button
                      key={table.id}
                      type="button"
                      disabled={!free || !open}
                      onClick={() => {
                        setSelected(null);
                        setSelectedHallZone(z.id);
                        setSelectedHallTables((prev) => prev.includes(table.id) ? prev.filter((id) => id !== table.id) : [...prev, table.id]);
                        setError(null);
                      }}
                      className={`rounded-lg border p-3 text-left transition ${active ? "border-gold bg-gold/10" : "border-white/10"} disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      <span className="block font-bold">Стол №{table.table_number}</span>
                      <span className="mt-1 block text-xs text-milk/60">{status}</span>
                      {active && <span className="mt-1 block text-xs text-beige">Выбран ✓</span>}
                    </button>
                  );
                })}
              </div>

              {chosen && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-beige">Выбрано столов: {selectedHallTables.length} из {hall.tableCount}</span>
                  <button type="button" className="btn btn-gold btn-sm" onClick={() => { setSelectedHallZone(null); setSelectedHallTables([]); }}>
                    Отменить выбор
                  </button>
                </div>
              )}
              {!chosen && (
                <button type="button" disabled={!open || !hall.tables.some((t) => t.is_available && !availability?.busyTables.includes(t.id))} onClick={() => { setSelected(null); setSelectedHallZone(z.id); setSelectedHallTables([]); setError(null); }} className="btn btn-gold btn-sm disabled:opacity-40">
                  Выбрать общий зал
                </button>
              )}
            </section>
          );
        })}

        {resources.length > 0 && (
          <div>
            <h3 className="mb-3 text-lg font-bold">Кабинки и другие места</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {resources.map((r) => {
                const st = stateOf(r);
                const can = st === "free" && open;
                const on = selected === r.id;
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
                        <button type="button" disabled={!can} onClick={() => { setSelected(r.id); setSelectedHallZone(null); setSelectedHallTables([]); setError(null); }} className="btn btn-gold btn-sm disabled:opacity-40">
                          {on ? "Выбрано ✓" : "Выбрать"}
                        </button>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <div className="adm-card grid gap-3 p-5 sm:grid-cols-2">
        <div>
          <label className="adm-label" htmlFor="b-name">Имя *</label>
          <input id="b-name" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="adm-input" />
        </div>
        <div>
          <label className="adm-label" htmlFor="b-phone">Телефон *</label>
          <input id="b-phone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="+7 777 123 45 67" value={phone} onChange={(e) => setPhone(e.target.value)} className="adm-input" />
        </div>
        <div className="sm:col-span-2">
          <label className="adm-label" htmlFor="b-comment">Комментарий</label>
          <textarea id="b-comment" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} className="adm-input" />
        </div>
        {error && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200 sm:col-span-2">{error}</p>}
        <button type="submit" disabled={pending || !open} className="btn btn-gold sm:col-span-2 disabled:opacity-50">{pending ? "Сохраняем…" : "Забронировать"}</button>
        <p className="text-xs text-milk/50 sm:col-span-2">Заявка сохраняется как «ожидает подтверждения». Бронь считается подтверждённой, только когда ресторан подтвердит её. Предоплата не требуется.</p>
      </div>

      <PhotoDialog title={photos?.title ?? ""} images={photos?.images ?? null} onClose={() => setPhotos(null)} />
    </form>
  );
}
