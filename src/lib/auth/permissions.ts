// Две роли. Разница между ними — только управление учётными записями (users.manage).
export type Role = "owner" | "admin";

export type Permission =
  | "panel.access"
  | "content.manage"   // меню, категории, фото, галереи, настройки, дизайн
  | "orders.manage"    // заказы
  | "bookings.manage"  // кабинки, банкеты, садақа, календарь
  | "users.manage";    // создание/удаление администраторов

const ALL_WORK: Permission[] = ["panel.access", "content.manage", "orders.manage", "bookings.manage"];

const MATRIX: Record<Role, readonly Permission[]> = {
  owner: [...ALL_WORK, "users.manage"],
  admin: ALL_WORK,
};

export function isRole(value: unknown): value is Role {
  return value === "owner" || value === "admin";
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return isRole(role) && MATRIX[role].includes(permission);
}
