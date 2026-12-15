import { normalizePhone } from "@/lib/orders/parse";
import { toRange } from "@/lib/bookings/time";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Raw = Record<string, unknown>;
const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max + 1) : "");
const int = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && /^\d{1,6}$/.test(v.trim()) ? Number(v) : NaN);

interface Common { date: string; time: string; durationMin: number; guests: number; name: string; phone: string; comment: string | null; idempotencyKey: string; startsAt: string; endsAt: string }
type R<T> = { ok: true; value: T } | { ok: false; error: string };

function common(raw: Raw, defaultDuration: number, maxGuests: number): R<Common> {
  if (s(raw.website, 50)) return { ok: false, error: "Не удалось отправить заявку." };
  const name = s(raw.name, 80);
  if (!name) return { ok: false, error: "Укажите имя." };
  if (name.length > 80) return { ok: false, error: "Имя не длиннее 80 символов." };
  const phone = normalizePhone(raw.phone);
  if (!phone) return { ok: false, error: "Укажите корректный номер телефона, например +7 777 123 45 67." };
  const guests = int(raw.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > maxGuests) return { ok: false, error: `Количество гостей: от 1 до ${maxGuests}.` };
  const duration = raw.durationMin === undefined || raw.durationMin === "" ? defaultDuration : int(raw.durationMin);
  const date = s(raw.date, 10), time = s(raw.time, 5);
  const range = toRange(date, time, duration);
  if (!range) return { ok: false, error: "Укажите дату, время начала и длительность." };
  const [hours, minutes] = time.split(":").map(Number);
  const startMinutes = hours * 60 + minutes;

  if (startMinutes < 600 || startMinutes + duration > 1440) {
    return { ok: false, error: "Бронирование доступно с 10:00 до 00:00. Выберите другое время или длительность." };
  }  
  const comment = typeof raw.comment === "string" ? raw.comment.replace(/\r/g, "").trim() : "";
  if (comment.length > 500) return { ok: false, error: "Комментарий не длиннее 500 символов." };
  const key = raw.idempotencyKey;
  if (typeof key !== "string" || !UUID.test(key)) return { ok: false, error: "Обновите страницу и повторите отправку." };
  return { ok: true, value: { date, time, durationMin: duration, guests, name, phone, comment: comment || null, idempotencyKey: key.toLowerCase(), ...range } };
}

export interface TableBookingInput extends Common { zoneId: string; boothId: string | null; hallTableIds: string[] }
export function parseTableBooking(raw: Raw): R<TableBookingInput> {
  const c = common(raw, 120, 200);
  if (!c.ok) return c;
  const zoneId = s(raw.zoneId, 40), boothId = s(raw.boothId, 40);
  if (!UUID.test(zoneId)) return { ok: false, error: "Выберите этаж или зону." };
  if (boothId && !UUID.test(boothId)) return { ok: false, error: "Некорректная кабинка." };
  const rawIds = raw.hallTableIds;
  if (rawIds !== undefined && !Array.isArray(rawIds)) return { ok: false, error: "Некорректный список столов." };
  const hallTableIds = (rawIds ?? []) as unknown[];
  if (hallTableIds.length > 100 || hallTableIds.some((id) => typeof id !== "string" || !UUID.test(id)) || new Set(hallTableIds).size !== hallTableIds.length) return { ok: false, error: "Проверьте выбранные столы." };
  if (hallTableIds.length && boothId) return { ok: false, error: "Выберите столы или кабинку." };
  return { ok: true, value: { ...c.value, zoneId, boothId: boothId || null, hallTableIds: hallTableIds as string[] } };
}

export interface EventBookingInput extends Common { packageId: string; eventType: string | null }
export function parseEventBooking(raw: Raw): R<EventBookingInput> {
  const c = common(raw, 240, 1000);
  if (!c.ok) return c;
  const packageId = s(raw.packageId, 40);
  if (!UUID.test(packageId)) return { ok: false, error: "Выберите предложение." };
  const eventType = s(raw.eventType, 80);
  return { ok: true, value: { ...c.value, packageId, eventType: eventType || null } };
}
