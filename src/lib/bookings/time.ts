// Время бронирования. Ресторан работает по времени Алматы (UTC+5, без перехода на летнее время).
export const TZ = "Asia/Almaty";
const OFFSET = "+05:00";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Реальная календарная дата: 2030-02-30 не существует (JavaScript молча переносит её на март). */
export function isRealDate(date: string): boolean {
  if (!DATE.test(date)) return false;
  const [y, m, d] = date.split("-").map(Number);
  const u = new Date(Date.UTC(y, m - 1, d));
  return u.getUTCFullYear() === y && u.getUTCMonth() === m - 1 && u.getUTCDate() === d;
}

export function toRange(date: string, time: string, durationMin: number, maxMin = 720): { startsAt: string; endsAt: string } | null {
  if (!isRealDate(date) || !TIME.test(time) || !Number.isInteger(durationMin) || durationMin < 30 || durationMin > maxMin) return null;
  const start = new Date(`${date}T${time}:00${OFFSET}`);
  if (Number.isNaN(start.getTime())) return null;
  return { startsAt: start.toISOString(), endsAt: new Date(start.getTime() + durationMin * 60_000).toISOString() };
}

export function windowError(startsAt: string, now: Date, maxDaysAhead = 180): string | null {
  const t = new Date(startsAt).getTime();
  if (t < now.getTime() - 5 * 60_000) return "Это время уже прошло. Выберите будущую дату и время.";
  if (t > now.getTime() + maxDaysAhead * 86_400_000) return `Бронирование доступно не более чем на ${maxDaysAhead} дней вперёд.`;
  return null;
}

const d = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const h = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const fmtRangeRu = (startsAt: string | Date, endsAt: string | Date) => {
  const s = new Date(startsAt).toISOString(), e = new Date(endsAt).toISOString();
  return `${d(s)}, ${h(s)}–${h(e)}`;
};
export const almatyDate = (iso: string | Date) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });
