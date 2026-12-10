// Проверка форм настроек сайта (чистая логика).
type Raw = Record<string, string | undefined>;
export type SParsed<T> = { ok: true; value: T } | { ok: false; error: string };
const t = (v: string | undefined, max: number) => (v ?? "").trim().slice(0, max + 1);
const orNull = (s: string) => (s ? s : null);
const checked = (v: string | undefined) => v === "on" || v === "true";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function httpsUrl(v: string): boolean {
  try { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password; } catch { return false; }
}

/** Международный номер: 11–15 цифр, казахстанское «8 7xx…» превращается в «+7 7xx…». */
export function parseWhatsappNumber(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("8")) d = `7${d.slice(1)}`;
  return d.length >= 11 && d.length <= 15 ? `+${d}` : null;
}

export function parseWhatsapp(raw: Raw): SParsed<{ whatsapp_number: string }> {
  const n = parseWhatsappNumber(raw.whatsapp_number ?? "");
  return n ? { ok: true, value: { whatsapp_number: n } } : { ok: false, error: "Укажите номер WhatsApp полностью, например +7 700 597 60 64." };
}

export function parseContacts(raw: Raw): SParsed<{ phone: string | null; address: string | null; map_url: string | null; instagram_url: string | null; social_links: { label: string; url: string }[]; contact_text: string | null }> {
  const phone = t(raw.phone, 40), address = t(raw.address, 200), map = t(raw.map_url, 500), insta = t(raw.instagram_url, 300), text = t(raw.contact_text, 1000);
  if (phone.length > 40 || address.length > 200 || text.length > 1000) return { ok: false, error: "Одно из полей слишком длинное." };
  if (phone && phone.replace(/\D/g, "").length < 10) return { ok: false, error: "Телефон указан неверно." };
  if (map && !httpsUrl(map)) return { ok: false, error: "Ссылка на карту должна начинаться с https://" };
  if (insta && !httpsUrl(insta)) return { ok: false, error: "Ссылка на Instagram должна начинаться с https://" };
  const links: { label: string; url: string }[] = [];
  for (const line of (raw.social_links ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const [label, ...rest] = line.split("|");
    const url = rest.join("|").trim();
    if (!label.trim() || !httpsUrl(url)) return { ok: false, error: `Соцсети: строка «${line.slice(0, 40)}» должна быть в виде «Название | https://ссылка».` };
    links.push({ label: label.trim().slice(0, 40), url });
  }
  if (links.length > 10) return { ok: false, error: "Не более 10 ссылок на соцсети." };
  return { ok: true, value: { phone: orNull(phone), address: orNull(address), map_url: orNull(map), instagram_url: orNull(insta), social_links: links, contact_text: orNull(text) } };
}

export function parseGeneral(raw: Raw): SParsed<Record<string, string | null>> {
  const name = t(raw.restaurant_name, 80), tagline = t(raw.tagline, 120), about = t(raw.about_text, 1500);
  if (!name) return { ok: false, error: "Укажите название ресторана." };
  if (name.length > 80 || tagline.length > 120 || about.length > 1500) return { ok: false, error: "Одно из полей слишком длинное." };
  return { ok: true, value: { restaurant_name: name, tagline: tagline || "Вкусно. Уютно. Для Вас!", about_text: orNull(about) } };
}

export function parseHero(raw: Raw): SParsed<Record<string, string | null>> {
  const title = t(raw.hero_title, 120), text = t(raw.hero_text, 300);
  if (!title) return { ok: false, error: "Укажите заголовок главного экрана." };
  if (title.length > 120 || text.length > 300) return { ok: false, error: "Одно из полей слишком длинное." };
  return { ok: true, value: { hero_title: title, hero_text: orNull(text) } };
}

export interface HoursRow { day: number; closed: boolean; opens: string | null; closes: string | null }
export function parseHours(raw: Raw): SParsed<{ rows: HoursRow[]; flags: { restaurant_open: boolean; delivery_enabled: boolean; pickup_enabled: boolean } }> {
  const rows: HoursRow[] = [];
  for (let d = 0; d < 7; d++) {
    const closed = checked(raw[`closed_${d}`]);
    const o = t(raw[`open_${d}`], 5), c = t(raw[`close_${d}`], 5);
    if (!closed && (!TIME.test(o) || !TIME.test(c) || o === c)) return { ok: false, error: "Укажите время открытия и закрытия в формате ЧЧ:ММ для каждого рабочего дня или отметьте выходной." };
    rows.push({ day: d, closed, opens: closed ? null : o, closes: closed ? null : c });
  }
  return { ok: true, value: { rows, flags: { restaurant_open: checked(raw.restaurant_open), delivery_enabled: checked(raw.delivery_enabled), pickup_enabled: checked(raw.pickup_enabled) } } };
}

export function parseException(raw: Raw): SParsed<{ date: string; closed: boolean; opens: string | null; closes: string | null; note: string | null }> {
  const date = t(raw.date, 10);
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const real = dm ? new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3])) : null;
  if (!dm || !real || real.getUTCMonth() !== +dm[2] - 1 || real.getUTCDate() !== +dm[3]) return { ok: false, error: "Укажите существующую дату." };
  const closed = checked(raw.closed), o = t(raw.opens, 5), c = t(raw.closes, 5), note = t(raw.note, 200);
  if (note.length > 200) return { ok: false, error: "Заметка не длиннее 200 символов." };
  if (!closed && (!TIME.test(o) || !TIME.test(c) || o === c)) return { ok: false, error: "Для особого графика укажите время или отметьте «Закрыто»." };
  return { ok: true, value: { date, closed, opens: closed ? null : o, closes: closed ? null : c, note: orNull(note) } };
}
