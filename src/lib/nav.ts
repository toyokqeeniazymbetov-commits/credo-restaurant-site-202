export interface NavItem { href: string; label: string }

export function buildNav(has: { banquets: boolean; sadaqa: boolean; gallery: boolean }): NavItem[] {
  return [
    { href: "/menu", label: "Меню" },
    { href: "/booking", label: "Бронирование" },
    { href: "/#about", label: "О ресторане" },
    ...(has.banquets ? [{ href: "/#banquets", label: "Банкеты" }] : []),
    ...(has.sadaqa ? [{ href: "/#sadaqa", label: "Садақа" }] : []),
    ...(has.gallery ? [{ href: "/gallery", label: "Галерея" }] : []),
    { href: "/#contacts", label: "Контакты" },
  ];
}
