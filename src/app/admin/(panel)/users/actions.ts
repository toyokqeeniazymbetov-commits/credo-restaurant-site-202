"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/auth/audit";
import { actionUser } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/password";
import { validatePassword } from "@/lib/auth/password-policy";
import { query } from "@/lib/db";

const done = (code: string): never => redirect(`/admin/users?m=${code}`);

/** Все операции с учётными записями — только Owner, проверка роли на сервере. Затрагивают только роль admin. */
async function owner() {
  const u = await actionUser("users.manage");
  if (!u) redirect("/admin?denied=1");
  return u;
}

const idSchema = z.string().uuid();

export async function createAdminAction(fd: FormData): Promise<void> {
  const actor = await owner();
  const p = z.object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().max(200),
  }).safeParse({ name: fd.get("name"), email: fd.get("email"), password: fd.get("password") });
  if (!p.success) return done("invalid");
  if (validatePassword(p.data.password, { email: p.data.email })) return done("weak");

  let id: string | undefined;
  try {
    const rows = await query<{ id: string }>(
      "INSERT INTO users (email, name, password_hash, role) VALUES ($1,$2,$3,'admin') RETURNING id",
      [p.data.email, p.data.name, await hashPassword(p.data.password)]);
    id = rows[0].id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return done("exists");
    console.error("[users.create]", e instanceof Error ? e.message : e);
    return done("error");
  }
  await audit(actor.id, "user.create", "user", id, { email: p.data.email, role: "admin" });
  return done("created");
}

export async function deleteAdminAction(fd: FormData): Promise<void> {
  const actor = await owner();
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return done("invalid");
  const rows = await query<{ email: string }>("DELETE FROM users WHERE id = $1 AND role = 'admin' RETURNING email", [id.data]);
  if (!rows.length) return done("notfound");
  await audit(actor.id, "user.delete", "user", id.data, { email: rows[0].email });
  return done("deleted");
}

export async function toggleAdminAction(fd: FormData): Promise<void> {
  const actor = await owner();
  const id = idSchema.safeParse(fd.get("id"));
  const active = fd.get("active") === "true";
  if (!id.success) return done("invalid");
  const rows = await query<{ id: string }>("UPDATE users SET is_active = $2 WHERE id = $1 AND role = 'admin' RETURNING id", [id.data, active]);
  if (!rows.length) return done("notfound");
  if (!active) await query("DELETE FROM sessions WHERE user_id = $1", [id.data]);
  await audit(actor.id, active ? "user.activate" : "user.deactivate", "user", id.data);
  return done(active ? "activated" : "deactivated");
}

export async function resetAdminPasswordAction(fd: FormData): Promise<void> {
  const actor = await owner();
  const id = idSchema.safeParse(fd.get("id"));
  const password = String(fd.get("password") ?? "");
  if (!id.success) return done("invalid");
  const [target] = await query<{ email: string }>("SELECT email FROM users WHERE id = $1 AND role = 'admin'", [id.data]);
  if (!target) return done("notfound");
  if (validatePassword(password, { email: target.email })) return done("weak");
  await query("UPDATE users SET password_hash = $2 WHERE id = $1", [id.data, await hashPassword(password)]);
  await query("DELETE FROM sessions WHERE user_id = $1", [id.data]);
  await audit(actor.id, "user.reset_password", "user", id.data);
  return done("reset");
}
