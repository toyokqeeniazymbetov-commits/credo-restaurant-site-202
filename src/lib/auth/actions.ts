"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { query } from "@/lib/db";
import { audit } from "./audit";
import { LOGIN_PATH } from "./constants";
import { dummyHash, verifyPassword } from "./password";
import { safeNext } from "./redirect";
import { createSession, destroyCurrentSession, getCurrentUser } from "./session";
import { decideThrottle, WINDOW_MINUTES } from "./throttle";

export interface LoginState { error?: string }

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
  next: z.string().max(200).optional(),
});

async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse({
    email: formData.get("email"), password: formData.get("password"), next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return { error: "Введите корректный email и пароль." };
  const { email, password, next } = parsed.data;

  try {
    const ip = await clientIp();
    const failures = (col: "email" | "ip", val: string) =>
      query<{ n: number; oldest: Date | null }>(
        `SELECT count(*)::int AS n, min(created_at) AS oldest FROM login_attempts
         WHERE ${col} = $1 AND success = false AND created_at > now() - $2::int * interval '1 minute'`,
        [val, WINDOW_MINUTES]);
    const [[byEmail], [byIp]] = await Promise.all([failures("email", email), failures("ip", ip)]);
    const throttle = decideThrottle({
      emailFailures: byEmail.n, emailOldest: byEmail.oldest, ipFailures: byIp.n, ipOldest: byIp.oldest, now: new Date(),
    });
    if (throttle.blocked) return { error: `Слишком много неудачных попыток. Повторите через ${throttle.retryAfterMinutes} мин.` };

    const [user] = await query<{ id: string; password_hash: string }>(
      "SELECT id, password_hash FROM users WHERE lower(email) = $1 AND is_active", [email]);
    const ok = user ? await verifyPassword(password, user.password_hash) : (await verifyPassword(password, await dummyHash()), false);

    await query("INSERT INTO login_attempts (email, ip, success) VALUES ($1,$2,$3)", [email, ip, Boolean(user && ok)]);
    if (!user || !ok) return { error: "Неверный email или пароль." };

    await query("DELETE FROM login_attempts WHERE email = $1 AND success = false", [email]);
    await query("DELETE FROM sessions WHERE expires_at < now()");
    await createSession(user.id);
    await query("UPDATE users SET last_login_at = now() WHERE id = $1", [user.id]);
    await audit(user.id, "login", "user", user.id);
  } catch (e) {
    console.error("[login]", e instanceof Error ? e.message : e);
    return { error: "Не удалось выполнить вход. Попробуйте позже." };
  }
  redirect(safeNext(next));
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  await destroyCurrentSession();
  if (user) await audit(user.id, "logout", "user", user.id);
  redirect(LOGIN_PATH);
}
