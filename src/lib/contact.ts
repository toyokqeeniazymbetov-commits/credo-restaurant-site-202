import type { SiteSettings } from "@/lib/queries";

const digits = (s: string | null) => (s ?? "").replace(/\D/g, "");

export function telHref(phone: string | null): string | null {
  const d = digits(phone);
  return d ? `tel:+${d}` : null;
}

/** Приводит номер к международному виду для wa.me: казахстанское «8 7xx…» (11 цифр) превращается в «7 7xx…». */
export function whatsappDigits(number: string | null): string {
  const d = digits(number);
  return d.length === 11 && d.startsWith("8") ? `7${d.slice(1)}` : d;
}

export function whatsappHref(number: string | null, text: string): string | null {
  const d = whatsappDigits(number);
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : null;
}

/** Временный путь связи, пока нет форм бронирования (этапы 10–13): WhatsApp → телефон → блок контактов. */
export function reachHref(s: SiteSettings, text: string): string {
  return whatsappHref(s.whatsappNumber, text) ?? telHref(s.phone) ?? "#contacts";
}
