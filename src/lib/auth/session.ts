import { cache } from "react";
import { cookies, headers } from "next/headers";
import { query } from "@/lib/db";
import { serverEnv } from "@/lib/env";
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from "./constants";
import { generateToken, hashToken } from "./tokens";
import type { Role } from "./permissions";

export interface SessionUser { id: string; email: string; name: string; role: Role }

const tokenHash = (token: string) => hashToken(token, serverEnv().SESSION_SECRET);

export async function createSession(userId: string): Promise<void> {
  const token = generateToken();
  const ua = (await headers()).get("user-agent")?.slice(0, 255) ?? null;
  await query(
    `INSERT INTO sessions (user_id, token_hash, user_agent, expires_at)
     VALUES ($1, $2, $3, now() + $4::int * interval '1 second')`,
    [userId, tokenHash(token), ua, SESSION_TTL_SECONDS]);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_TTL_SECONDS,
  });
}

/** Текущий пользователь по cookie. Сессия действительна, только если не истекла и учётная запись активна. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const rows = await query<SessionUser>(
      `SELECT u.id, u.email, u.name, u.role
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active`,
      [tokenHash(token)]);
    return rows[0] ?? null;
  } catch (e) {
    console.error("[session]", e instanceof Error ? e.message : e);
    return null;
  }
});

export async function currentTokenHash(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? tokenHash(token) : null;
}

export async function destroyCurrentSession(): Promise<void> {
  const h = await currentTokenHash();
  if (h) await query("DELETE FROM sessions WHERE token_hash = $1", [h]);
  (await cookies()).delete(SESSION_COOKIE);
}
