import { redirect } from "next/navigation";
import { LOGIN_PATH } from "./constants";
import { can, type Permission } from "./permissions";
import { getCurrentUser, type SessionUser } from "./session";

/** Для страниц: нет сессии → на вход. Вызывать в КАЖДОЙ админ-странице (layout не перепроверяется при навигации). */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(LOGIN_PATH);
  return user;
}

/** Для страниц: нет права → на главную админки с сообщением. */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) redirect("/admin?denied=1");
  return user;
}

/** Для server actions и API: возвращает пользователя или null (без redirect), проверка роли — на сервере. */
export async function actionUser(permission: Permission): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  return user && can(user.role, permission) ? user : null;
}
