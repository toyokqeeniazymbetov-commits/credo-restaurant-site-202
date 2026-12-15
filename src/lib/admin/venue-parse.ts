import { parseSections, type PkgSection } from "@/lib/events/sections";
import { toRange } from "@/lib/bookings/time";

type Raw = Record<string, string | undefined>;
export type VParsed<T> = { ok: true; value: T } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const t = (v: string | undefined, max: number) => (v ?? "").trim().slice(0, max + 1);
const chk = (v: string | undefined) => v === "on" || v === "true";
const int = (v: string | undefined, min: number, max: number): number | null | "bad" => {
  const s = (v ?? "").trim(); if (!s) return null;
  if (!/^-?\d{1,9}$/.test(s)) return "bad"; const n = Number(s); return n < min || n > max ? "bad" : n;
};
const STATUS = ["draft", "published", "hidden"];

export function parseZone(raw: Raw): VParsed<{ description: string | null; capacity: number | null; is_available: boolean; table_count?: number; guests_per_table?: number }> {
  const d = t(raw.description, 1000), cap = int(raw.capacity, 1, 5000);
  const count = raw.table_count === undefined ? undefined : int(raw.table_count, 1, 100);
  const perTable = raw.guests_per_table === undefined ? undefined : int(raw.guests_per_table, 1, 100);
  if (d.length > 1000) return { ok: false, error: "Описание не длиннее 1000 символов." };
  if (cap === "bad") return { ok: false, error: "Вместимость: целое число от 1 до 5000." };
  if (count === "bad" || count === null) return { ok: false, error: "Количество столов: целое число от 1 до 100." };
  if (perTable === "bad" || perTable === null) return { ok: false, error: "Вместимость стола: целое число от 1 до 100." };
  return { ok: true, value: { description: d || null, capacity: cap, is_available: chk(raw.is_available), ...(count === undefined ? {} : { table_count: count }), ...(perTable === undefined ? {} : { guests_per_table: perTable }) } };
}

export function parseBooth(raw: Raw): VParsed<{ name: string; number: string | null; capacity: number; description: string | null; sort_order: number; entry_fee_tzs: number; is_available: boolean; is_active: boolean }> {
  const name = t(raw.name, 80), number = t(raw.number, 20), d = t(raw.description, 1000), cap = int(raw.capacity, 1, 500), sort = int(raw.sort_order, -100000, 100000), fee = int(raw.entry_fee_tzs || "10000", 0, 10000000);
  if (!name) return { ok: false, error: "Укажите название кабинки." };
  if (name.length > 80 || number.length > 20 || d.length > 1000) return { ok: false, error: "Одно из полей слишком длинное." };
  if (cap === null || cap === "bad") return { ok: false, error: "Вместимость: целое число от 1 до 500." };
  if (sort === "bad") return { ok: false, error: "Порядок — целое число." };
  if (fee === null || fee === "bad") return { ok: false, error: "Цена входа: целое число от 0 до 10 000 000 ₸." };
  return { ok: true, value: { name, number: number || null, capacity: cap, description: d || null, sort_order: sort ?? 0, entry_fee_tzs: fee, is_available: chk(raw.is_available), is_active: chk(raw.is_active) } };
}

export function parseBlock(raw: Raw): VParsed<{ target: string; boothId: string | null; startsAt: string; endsAt: string; note: string | null }> {
  const target = t(raw.target, 40), booth = t(raw.boothId, 40), note = t(raw.note, 200);
  if (booth && !UUID.test(booth)) return { ok: false, error: "Некорректная кабинка." };
  if (!booth && !UUID.test(target)) return { ok: false, error: "Выберите, что закрыть." };
  if (target && !UUID.test(target)) return { ok: false, error: "Некорректная зона." };
  const dur = int(raw.durationMin, 30, 1440);
  const r = dur === null || dur === "bad" ? null : toRange(t(raw.date, 10), t(raw.time, 5), dur, 1440);
  if (!r) return { ok: false, error: "Укажите дату, время начала и длительность." };
  return { ok: true, value: { target, boothId: booth || null, startsAt: r.startsAt, endsAt: r.endsAt, note: note || null } };
}

export function parsePackage(raw: Raw): VParsed<{ name: string; subtitle: string | null; price: number; maxGuests: number; hallId: string | null; sections: PkgSection[]; internalNote: string | null; sortOrder: number; status: string }> {
  const name = t(raw.name, 100), sub = t(raw.subtitle, 150), note = t(raw.internal_note, 500), hall = t(raw.hall_id, 40);
  const price = int(raw.price, 1, 10_000_000), max = int(raw.max_guests, 1, 5000), sort = int(raw.sort_order, -100000, 100000);
  if (!name) return { ok: false, error: "Укажите название." };
  if (name.length > 100 || sub.length > 150 || note.length > 500) return { ok: false, error: "Одно из полей слишком длинное." };
  if (price === null || price === "bad") return { ok: false, error: "Цена за человека: целое число в тенге." };
  if (max === null || max === "bad") return { ok: false, error: "Максимум гостей: целое число." };
  if (sort === "bad") return { ok: false, error: "Порядок — целое число." };
  if (hall && !UUID.test(hall)) return { ok: false, error: "Некорректный зал." };
  const status = STATUS.includes(raw.status ?? "") ? (raw.status as string) : "draft";
  const secs = parseSections(raw.sections ?? "");
  if (!secs.ok) return { ok: false, error: secs.error };
  return { ok: true, value: { name, subtitle: sub || null, price, maxGuests: max, hallId: hall || null, sections: secs.sections, internalNote: note || null, sortOrder: sort ?? 0, status } };
}

export function parseGallery(raw: Raw): VParsed<{ name: string; description: string | null; sortOrder: number; status: string }> {
  const name = t(raw.name, 80), d = t(raw.description, 500), sort = int(raw.sort_order, -100000, 100000);
  if (!name) return { ok: false, error: "Укажите название галереи." };
  if (name.length > 80 || d.length > 500) return { ok: false, error: "Одно из полей слишком длинное." };
  if (sort === "bad") return { ok: false, error: "Порядок — целое число." };
  return { ok: true, value: { name, description: d || null, sortOrder: sort ?? 0, status: STATUS.includes(raw.status ?? "") ? (raw.status as string) : "published" } };
}
