import { can, type Permission, type Role } from "@/lib/auth/permissions";

export type NavStatus = "ready" | "soon";

export interface AdminSection {
  slug: string;            // путь: /admin/<slug>; "" — главная админки
  label: string;
  group: string;
  status: NavStatus;
  stage?: number;          // этап плана разработки, на котором раздел будет реализован
  perm?: Permission;
  about?: string;          // что будет в разделе
}

/**
 * Единый реестр разделов админ-панели CREDO. Все будущие функции подключаются сюда:
 * когда раздел реализован, меняется status на "ready" и добавляется страница.
 * Пункты ТЗ «Добавление / Редактирование / Удаление блюд» (4–6) — один раздел «Меню и блюда».
 */
export const ADMIN_SECTIONS: AdminSection[] = [
  { slug: "", label: "Dashboard", group: "Обзор", status: "ready" },

  { slug: "menu", label: "Меню и блюда", group: "Меню", status: "ready", perm: "content.manage" },
  { slug: "categories", label: "Категории", group: "Меню", status: "ready", perm: "content.manage" },
  { slug: "dish-photos", label: "Фотографии блюд", group: "Меню", status: "ready", perm: "content.manage" },

  { slug: "orders", label: "Заказы", group: "Заказы и бронирование", status: "ready", perm: "orders.manage" },
  { slug: "order-history", label: "История заказов", group: "Заказы и бронирование", status: "ready", perm: "orders.manage" },
  { slug: "bookings", label: "Бронирование кабинок", group: "Заказы и бронирование", status: "ready", perm: "bookings.manage" },
  { slug: "first-floor", label: "Первый этаж", group: "Заказы и бронирование", status: "ready", perm: "bookings.manage" },
  { slug: "second-floor", label: "Второй этаж", group: "Заказы и бронирование", status: "ready", perm: "bookings.manage" },
  { slug: "balcony", label: "Балкон", group: "Заказы и бронирование", status: "ready", perm: "bookings.manage" },

  { slug: "banquets", label: "Банкетные предложения", group: "Банкеты и садақа", status: "ready", perm: "bookings.manage" },
  { slug: "sadaqa", label: "Садақа", group: "Банкеты и садақа", status: "ready", perm: "bookings.manage" },
  { slug: "calendar", label: "Календарь занятости", group: "Банкеты и садақа", status: "ready", perm: "bookings.manage" },

  { slug: "galleries", label: "Галереи", group: "Контент", status: "ready", perm: "content.manage" },

  { slug: "contacts", label: "Контакты", group: "Настройки", status: "ready", perm: "content.manage" },
  { slug: "whatsapp", label: "WhatsApp", group: "Настройки", status: "ready", perm: "content.manage" },
  { slug: "telegram", label: "Telegram", group: "Настройки", status: "ready", perm: "content.manage" },
  { slug: "hours", label: "Рабочее время", group: "Настройки", status: "ready", perm: "content.manage" },
  { slug: "settings", label: "Настройки сайта", group: "Настройки", status: "ready", perm: "content.manage" },
  { slug: "design", label: "Дизайн и оформление", group: "Настройки", status: "ready", perm: "content.manage" },
  { slug: "brand", label: "Логотип и фирменный стиль", group: "Настройки", status: "ready", perm: "content.manage" },

  { slug: "users", label: "Управление администраторами", group: "Доступ", status: "ready", perm: "users.manage" },
];

export const hrefOf = (s: AdminSection) => (s.slug ? `/admin/${s.slug}` : "/admin");

export interface AdminNavGroup { title: string; items: { href: string; label: string; status: NavStatus }[] }

/** Меню для роли: разделы без права доступа не показываются. */
export function navForRole(role: Role): AdminNavGroup[] {
  const groups = new Map<string, AdminNavGroup>();
  for (const s of ADMIN_SECTIONS) {
    if (s.perm && !can(role, s.perm)) continue;
    const g = groups.get(s.group) ?? { title: s.group, items: [] };
    g.items.push({ href: hrefOf(s), label: s.label, status: s.status });
    groups.set(s.group, g);
  }
  return [...groups.values()];
}
