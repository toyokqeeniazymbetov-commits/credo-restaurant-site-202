"use server";

import { redirect } from "next/navigation";
import { audit } from "@/lib/auth/audit";
import { actionUser } from "@/lib/auth/guard";
import { query, withTransaction } from "@/lib/db";
import { formToRecord, isUuid } from "@/lib/admin/util";
import { parseContacts, parseException, parseGeneral, parseHero, parseHours, parseWhatsapp, type SParsed } from "@/lib/admin/settings-parse";

async function editor() {
  const u = await actionUser("content.manage");
  if (!u) redirect("/admin?denied=1");
  return u;
}
const back = (path: string, r: { m?: string; e?: string }): never =>
  redirect(`${path}?${r.e ? `e=${encodeURIComponent(r.e.slice(0, 200))}` : `m=${r.m ?? "saved"}`}`);

async function saveSettings(path: string, userId: string, values: Record<string, unknown>, what: string): Promise<never> {
  await withTransaction(async (c) => {
    for (const [k, v] of Object.entries(values))
      await c.query("INSERT INTO site_settings (key, value, updated_by) VALUES ($1, $2::jsonb, $3) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by", [k, JSON.stringify(v), userId]);
  });
  await audit(userId, "settings.update", "settings", what, { keys: Object.keys(values) });
  return back(path, { m: "saved" });
}

function run<T>(path: string, p: SParsed<T>): T {
  if (!p.ok) return back(path, { e: p.error });
  return p.value;
}

export async function saveContactsAction(fd: FormData): Promise<void> {
  const u = await editor(); const v = run("/admin/contacts", parseContacts(formToRecord(fd)));
  await saveSettings("/admin/contacts", u.id, v, "contacts");
}
export async function saveWhatsappAction(fd: FormData): Promise<void> {
  const u = await editor(); const v = run("/admin/whatsapp", parseWhatsapp(formToRecord(fd)));
  await saveSettings("/admin/whatsapp", u.id, v, "whatsapp");
}
export async function saveGeneralAction(fd: FormData): Promise<void> {
  const u = await editor(); const v = run("/admin/settings", parseGeneral(formToRecord(fd)));
  await saveSettings("/admin/settings", u.id, v, "general");
}
export async function saveHeroAction(fd: FormData): Promise<void> {
  const u = await editor(); const v = run("/admin/design", parseHero(formToRecord(fd)));
  await saveSettings("/admin/design", u.id, v, "hero");
}

export async function saveHoursAction(fd: FormData): Promise<void> {
  const u = await editor(); const v = run("/admin/hours", parseHours(formToRecord(fd)));
  await withTransaction(async (c) => {
    for (const r of v.rows)
      await c.query(
        `INSERT INTO working_hours (day_of_week, opens_at, closes_at, is_closed) VALUES ($1,$2,$3,$4)
         ON CONFLICT (day_of_week) DO UPDATE SET opens_at = EXCLUDED.opens_at, closes_at = EXCLUDED.closes_at, is_closed = EXCLUDED.is_closed`,
        [r.day, r.opens, r.closes, r.closed]);
    for (const [k, val] of Object.entries(v.flags))
      await c.query("INSERT INTO site_settings (key, value, updated_by) VALUES ($1, $2::jsonb, $3) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by", [k, JSON.stringify(val), u.id]);
  });
  await audit(u.id, "settings.hours", "settings", "hours", v.flags);
  back("/admin/hours", { m: "saved" });
}

export async function addExceptionAction(fd: FormData): Promise<void> {
  const u = await editor(); const v = run("/admin/hours", parseException(formToRecord(fd)));
  await query(
    `INSERT INTO schedule_exceptions (on_date, is_closed, opens_at, closes_at, note) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (on_date) DO UPDATE SET is_closed = EXCLUDED.is_closed, opens_at = EXCLUDED.opens_at, closes_at = EXCLUDED.closes_at, note = EXCLUDED.note`,
    [v.date, v.closed, v.opens, v.closes, v.note]);
  await audit(u.id, "settings.exception", "settings", v.date);
  back("/admin/hours", { m: "saved" });
}

export async function deleteExceptionAction(fd: FormData): Promise<void> {
  const u = await editor(); const id = fd.get("id");
  if (!isUuid(id)) back("/admin/hours", { e: "Некорректный запрос." });
  await query("DELETE FROM schedule_exceptions WHERE id = $1", [id]);
  await audit(u.id, "settings.exception.delete", "settings", String(id));
  back("/admin/hours", { m: "deleted" });
}
