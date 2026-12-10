"use server";

import { z } from "zod";
import { audit } from "@/lib/auth/audit";
import { actionUser } from "@/lib/auth/guard";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { validatePassword } from "@/lib/auth/password-policy";
import { currentTokenHash } from "@/lib/auth/session";
import { query } from "@/lib/db";

export interface PasswordState { ok?: string; error?: string }

export async function changePasswordAction(_prev: PasswordState, fd: FormData): Promise<PasswordState> {
  const user = await actionUser("panel.access");
  if (!user) return { error: "Сессия истекла. Войдите заново." };
  const p = z.object({ current: z.string().max(200), next: z.string().max(200), repeat: z.string().max(200) })
    .safeParse({ current: fd.get("current"), next: fd.get("next"), repeat: fd.get("repeat") });
  if (!p.success) return { error: "Проверьте введённые данные." };
  if (p.data.next !== p.data.repeat) return { error: "Новые пароли не совпадают." };
  const weak = validatePassword(p.data.next, { email: user.email });
  if (weak) return { error: weak };

  try {
    const [row] = await query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [user.id]);
    if (!row || !(await verifyPassword(p.data.current, row.password_hash))) return { error: "Текущий пароль указан неверно." };
    await query("UPDATE users SET password_hash = $2 WHERE id = $1", [user.id, await hashPassword(p.data.next)]);
    // Остальные сессии завершаются, текущая сохраняется
    await query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [user.id, (await currentTokenHash()) ?? ""]);
    await audit(user.id, "user.change_password", "user", user.id);
    return { ok: "Пароль изменён. Другие сессии завершены." };
  } catch (e) {
    console.error("[account.password]", e instanceof Error ? e.message : e);
    return { error: "Не удалось изменить пароль. Попробуйте позже." };
  }
}
