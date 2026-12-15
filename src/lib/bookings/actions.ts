"use server";

import { notify } from "@/lib/telegram";
import { eventText, tableBookingText } from "@/lib/notify-text";
import { busyResources, busyHallTables, createEventBooking, createTableBooking, getEventBooking, getTableBooking, hallBusy, whenOf } from "./db";
import { parseEventBooking, parseTableBooking } from "./parse";
import { shortId } from "./status";
import { toRange, windowError } from "./time";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type Res = { ok: true; id: string } | { ok: false; error: string };

export async function getAvailabilityAction(input: { zoneId: string; date: string; time: string; durationMin: number }): Promise<{ busy: string[]; busyTables: string[] } | { error: string }> {
  if (!UUID.test(String(input?.zoneId))) return { error: "Некорректная зона." };
  const r = toRange(String(input.date), String(input.time), Number(input.durationMin));
  if (!r) return { error: "Укажите дату, время и длительность." };
  const w = windowError(r.startsAt, new Date());
  if (w) return { error: w };
  try { const [busy, busyTables] = await Promise.all([busyResources(input.zoneId, r.startsAt, r.endsAt), busyHallTables(input.zoneId, r.startsAt, r.endsAt)]); return { busy, busyTables }; }
  catch (e) { console.error("[availability]", e instanceof Error ? e.message : e); return { error: "Не удалось проверить занятость." }; }
}

export async function createTableBookingAction(raw: Record<string, unknown>): Promise<Res> {
  const p = parseTableBooking(raw ?? {});
  if (!p.ok) return p;
  const w = windowError(p.value.startsAt, new Date());
  if (w) return { ok: false, error: w };
  const r = await createTableBooking(p.value);
  if (!r.ok) return r;
  if (!r.duplicate) {
    const b = await getTableBooking(r.id);
    if (b) await notify("table_booking", tableBookingText({ code: shortId(b.id), name: b.customer_name ?? "", phone: b.phone ?? "", zone: b.zone_name, booth: b.booth_name, when: whenOf(b), guests: b.guests ?? 0, comment: b.comment }), { type: "table_booking", id: b.id });
  }
  return { ok: true, id: r.id };
}

export async function createEventBookingAction(raw: Record<string, unknown>): Promise<Res> {
  const p = parseEventBooking(raw ?? {});
  if (!p.ok) return p;
  const w = windowError(p.value.startsAt, new Date(), 730);
  if (w) return { ok: false, error: w };
  const r = await createEventBooking(p.value);
  if (!r.ok) return r;
  if (!r.duplicate) {
    const e = await getEventBooking(r.id);
    if (e) await notify(e.kind === "banquet" ? "banquet" : "sadaqa", eventText({ code: shortId(e.id), kind: e.kind, name: e.customer_name ?? "", phone: e.phone ?? "", packageName: e.package_name ?? "", when: `${whenOf(e)}`, guests: e.guests ?? 0, total: e.estimated_total_tzs ?? 0, comment: e.comment }), { type: "event_booking", id: e.id });
  }
  return { ok: true, id: r.id };
}

/** Занятые даты и интервалы зала в месяце (для календаря на странице заявки). */
export async function hallBusyAction(input: { hallId: string; year: number; month: number }): Promise<{ date: string; from: string; to: string }[]> {
  if (!UUID.test(String(input?.hallId)) || !Number.isInteger(input.year) || !Number.isInteger(input.month) || input.month < 1 || input.month > 12 || input.year < 2024 || input.year > 2100) return [];
  try { return await hallBusy(input.hallId, input.year, input.month); } catch { return []; }
}

