"use server";

import { redirect } from "next/navigation";
import { audit } from "@/lib/auth/audit";
import { actionUser } from "@/lib/auth/guard";
import { query, withTransaction } from "@/lib/db";
import { deleteMediaIfUnused } from "@/lib/admin/media";
import { formToRecord, isUuid } from "@/lib/admin/util";
import { parseBlock, parseBooth, parseGallery, parsePackage, parseZone, type VParsed } from "@/lib/admin/venue-parse";
import { bookingNext, shortId } from "@/lib/bookings/status";
import { fmtRangeRu } from "@/lib/bookings/time";
import { eventText, tableBookingText } from "@/lib/notify-text";
import { notify } from "@/lib/telegram";

const NOACCESS = "/admin?denied=1";
async function venue() { const u = await actionUser("bookings.manage"); if (!u) redirect(NOACCESS); return u; }
async function content() { const u = await actionUser("content.manage"); if (!u) redirect(NOACCESS); return u; }
const go = (path: string, r: { m?: string; e?: string }): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${r.e ? `e=${encodeURIComponent(r.e.slice(0, 200))}` : `m=${r.m ?? "saved"}`}`);
const ok = <T,>(path: string, p: VParsed<T>): T => (p.ok ? p.value : go(path, { e: p.error }));
const isRedirect = (e: unknown) => typeof (e as { digest?: string }).digest === "string";
const code = (e: unknown) => (e as { code?: string }).code;

// ───────── Зоны и кабинки ─────────
export async function saveZoneAction(fd: FormData): Promise<void> {
  const u = await venue();
  const id = fd.get("id");
  const back = String(fd.get("back") ?? "/admin/first-floor");
  if (!isUuid(id) || !/^\/admin\/(first-floor|second-floor|balcony)$/.test(back)) go("/admin", { m: "e_invalid" });
  const v = ok(back, parseZone(formToRecord(fd)));
  const zone = (await query<{ slug: string }>("SELECT slug FROM zones WHERE id=$1", [id]))[0];
  if (!zone) go(back, { e: "Зона не найдена." });

  const hasHallSettings = fd.has("table_count") || fd.has("guests_per_table");
  const tableCount = Number(fd.get("table_count"));
  const guestsPerTable = Number(fd.get("guests_per_table"));

  if (hasHallSettings && (zone.slug !== "first-floor" ||
      !Number.isInteger(tableCount) || tableCount < 1 || tableCount > 100 ||
      !Number.isInteger(guestsPerTable) || guestsPerTable < 1 || guestsPerTable > 100)) {
    go(back, { e: "Проверьте количество столов и вместимость одного стола (от 1 до 100)." });
  }

  try {
    await withTransaction(async (c) => {
      await c.query(
        "UPDATE zones SET description=$2, capacity=$3, is_available=$4 WHERE id=$1",
        [id, v.description, v.capacity, v.is_available]
      );

      if (hasHallSettings) {
        const busy = await c.query(
          `SELECT ht.table_number
           FROM hall_tables ht
           JOIN table_booking_hall_tables a ON a.hall_table_id=ht.id
           JOIN table_bookings b ON b.id=a.booking_id
           WHERE ht.zone_id=$1 AND ht.table_number>$2
             AND b.status IN ('pending','confirmed','blocked')
             AND b.ends_at>now()
           LIMIT 1`,
          [id, tableCount]
        );
        if (busy.rows.length) throw new Error("Нельзя уменьшить количество столов: один из удаляемых столов занят будущим бронированием.");

        await c.query(
          `INSERT INTO hall_settings(zone_id,table_count,guests_per_table)
           VALUES($1,$2,$3)
           ON CONFLICT(zone_id) DO UPDATE
           SET table_count=EXCLUDED.table_count,
               guests_per_table=EXCLUDED.guests_per_table,
               updated_at=now()`,
          [id, tableCount, guestsPerTable]
        );

        await c.query(
          "UPDATE hall_tables SET is_active=(table_number <= $2) WHERE zone_id=$1",
          [id, tableCount]
        );
        await c.query(
          `INSERT INTO hall_tables(zone_id,table_number)
           SELECT $1,n FROM generate_series(1,$2) AS n
           ON CONFLICT(zone_id,table_number) DO UPDATE SET is_active=true`,
          [id, tableCount]
        );
      }
    });
  } catch (e) {
    if (isRedirect(e)) throw e;
    const message = e instanceof Error ? e.message : "";
    go(back, { e: message.includes("будущим бронированием") ? message : "Не удалось сохранить настройки зоны." });
  }

  await audit(u.id, "zone.update", "zone", id as string);
  go(back, { m: "saved" });
}

export async function setHallTableAvailabilityAction(fd: FormData): Promise<void> {
  const u = await venue();
  const id = fd.get("id");
  const available = fd.get("is_available") === "on";
  if (!isUuid(id)) go("/admin/first-floor", { e: "Некорректный стол." });

  const result = await query<{ zone_id: string; slug: string }>(
    "SELECT ht.zone_id, z.slug FROM hall_tables ht JOIN zones z ON z.id=ht.zone_id WHERE ht.id=$1 AND ht.is_active",
    [id]
  );
  if (!result[0] || result[0].slug !== "first-floor") go("/admin/first-floor", { e: "Стол не найден." });

  await query("UPDATE hall_tables SET is_available=$2 WHERE id=$1", [id, available]);
  await audit(u.id, "hall_table.availability", "hall_table", id as string, { is_available: available });
  go("/admin/first-floor", { m: "saved" });
}

export async function saveBoothAction(fd: FormData): Promise<void> {
  const u = await venue(); const id = String(fd.get("id") ?? ""); const zoneId = fd.get("zone_id");
  const back = id ? `/admin/booths/${id}` : "/admin/booths/new";
  if ((id && !isUuid(id)) || !isUuid(zoneId)) go("/admin", { m: "e_invalid" });
  const v = ok(id ? back : `${back}?zone=${zoneId}`, parseBooth(formToRecord(fd)));
  try {
    let bid = id;
    if (id) await query("UPDATE booths SET name=$2, number=$3, capacity=$4, description=$5, sort_order=$6, is_available=$7, is_active=$8, zone_id=$9, entry_fee_tzs=$10 WHERE id=$1", [id, v.name, v.number, v.capacity, v.description, v.sort_order, v.is_available, v.is_active, zoneId, v.entry_fee_tzs]);
    else bid = (await query<{ id: string }>("INSERT INTO booths (zone_id, name, number, capacity, description, sort_order, is_available, is_active, entry_fee_tzs) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id", [zoneId, v.name, v.number, v.capacity, v.description, v.sort_order, v.is_available, v.is_active, v.entry_fee_tzs]))[0].id;
    await audit(u.id, id ? "booth.update" : "booth.create", "booth", bid, { name: v.name });
    go(`/admin/booths/${bid}`, { m: id ? "saved" : "created" });
  } catch (e) {
    if (isRedirect(e)) throw e;
    console.error("[booth.save]", e instanceof Error ? e.message : e);
    go(id ? back : `${back}?zone=${zoneId}`, { e: "Не удалось сохранить кабинку." });
  }
}

/** Кабинка с историей бронирований не удаляется (чтобы не потерять данные), а отключается. */
export async function deleteBoothAction(fd: FormData): Promise<void> {
  const u = await venue(); const id = fd.get("id");
  if (!isUuid(id)) go("/admin", { m: "e_invalid" });
  const b = await query<{ n: number; zone: string }>("SELECT (SELECT count(*)::int FROM table_bookings WHERE booth_id = $1) AS n, (SELECT slug FROM zones z JOIN booths b ON b.zone_id = z.id WHERE b.id = $1) AS zone", [id]);
  if (!b[0]?.zone) go("/admin", { m: "e_notfound" });
  const back = `/admin/${b[0].zone}`;
  if (b[0].n > 0) {
    await query("UPDATE booths SET is_active = false, is_available = false WHERE id = $1", [id]);
    await audit(u.id, "booth.deactivate", "booth", id as string);
    go(back, { e: "У кабинки есть история бронирований, поэтому она отключена и скрыта с сайта, но не удалена." });
  }
  const media = await query<{ media_id: string }>("SELECT media_id FROM booth_images WHERE booth_id = $1", [id]);
  await query("DELETE FROM booths WHERE id = $1", [id]);
  await deleteMediaIfUnused(media.map((m) => m.media_id));
  await audit(u.id, "booth.delete", "booth", id as string);
  go(back, { m: "deleted" });
}

// ───────── Статусы бронирований и закрытие времени ─────────
export async function setBookingStatusAction(fd: FormData): Promise<void> {
  const u = await venue(); const id = fd.get("id"); const to = String(fd.get("to") ?? ""); const kind = fd.get("kind");
  const back = String(fd.get("back") ?? "/admin/bookings").startsWith("/admin/") ? String(fd.get("back")) : "/admin/bookings";
  if (!isUuid(id) || (kind !== "table" && kind !== "event")) go(back, { m: "e_invalid" });
  const table = kind === "table" ? "table_bookings" : "event_bookings";
  // Блокируем строку на время проверки и смены статуса: два администратора
  // не смогут одновременно выполнить несовместимые переходы.
  const changed = await withTransaction(async (c) => {
    const cur = await c.query<{ status: string }>(`SELECT status FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
    if (!cur.rows[0]) return "e_notfound";
    if (!bookingNext(cur.rows[0].status).includes(to)) return "e_transition";
    const updated = await c.query<{ id: string }>(`UPDATE ${table} SET status = $2 WHERE id = $1 RETURNING id`, [id, to]);
    return updated.rows.length ? "saved" : "e_transition";
  });
  if (changed !== "saved") go(back, { m: changed });
  await audit(u.id, `${kind}_booking.status`, kind as string, id as string, { to });
  if (to === "cancelled") {
    if (kind === "table") {
      const b = (await query<{ n: string; p: string; z: string; bo: string | null; g: number; s: Date; e: Date }>(`SELECT customer_name n, phone p, z.name z, bo.name bo, guests g, starts_at s, ends_at e FROM table_bookings b JOIN zones z ON z.id=b.zone_id LEFT JOIN booths bo ON bo.id=b.booth_id WHERE b.id=$1`, [id]))[0];
      if (b) await notify("table_booking_cancelled", tableBookingText({ code: shortId(id as string), name: b.n, phone: b.p, zone: b.z, booth: b.bo, when: fmtRangeRu(b.s, b.e), guests: b.g }, "cancelled"), { type: "table_booking", id: id as string });
    } else {
      const b = (await query<{ n: string; p: string; k: "banquet" | "sadaqa"; pn: string; g: number; t: number; s: Date; e: Date }>(`SELECT customer_name n, phone p, kind k, package_name pn, guests g, estimated_total_tzs t, starts_at s, ends_at e FROM event_bookings WHERE id=$1`, [id]))[0];
      if (b) await notify("event_cancelled", eventText({ code: shortId(id as string), kind: b.k, name: b.n, phone: b.p, packageName: b.pn, when: fmtRangeRu(b.s, b.e), guests: b.g, total: b.t }, "cancelled"), { type: "event_booking", id: id as string });
    }
  }
  go(back, { m: "saved" });
}

export async function createBlockAction(fd: FormData): Promise<void> {
  const u = await venue(); const kind = fd.get("kind"); const back = String(fd.get("back") ?? "/admin/bookings").startsWith("/admin/") ? String(fd.get("back")) : "/admin/bookings";
  const v = ok(back, parseBlock(formToRecord(fd)));
  try {
    if (kind === "event") await query("INSERT INTO event_bookings (hall_id, starts_at, ends_at, comment, status) VALUES ($1,$2,$3,$4,'blocked')", [v.target, v.startsAt, v.endsAt, v.note]);
    else {
      const zoneId = v.boothId ? (await query<{ zone_id: string }>("SELECT zone_id FROM booths WHERE id = $1 AND is_active", [v.boothId]))[0]?.zone_id : v.target;
      if (!zoneId) go(back, { e: "Кабинка не найдена." });
      await withTransaction(async (c) => {
        if (v.boothId) {
          await c.query("INSERT INTO table_bookings (zone_id, booth_id, starts_at, ends_at, comment, status) VALUES ($1,$2,$3,$4,$5,'blocked')", [zoneId, v.boothId, v.startsAt, v.endsAt, v.note]);
          return;
        }
        // Если у зоны есть кабинки, закрытие всей зоны должно занять каждую кабинку.
        // Одна запись с booth_id = NULL не конфликтует с записями по booth_id в исходном EXCLUDE.
        const booths = (await c.query<{ id: string }>("SELECT id FROM booths WHERE zone_id = $1 AND is_active ORDER BY id", [zoneId])).rows;
        if (booths.length) {
          for (const booth of booths) {
            await c.query("INSERT INTO table_bookings (zone_id, booth_id, starts_at, ends_at, comment, status) VALUES ($1,$2,$3,$4,$5,'blocked')", [zoneId, booth.id, v.startsAt, v.endsAt, v.note]);
          }
        } else {
          await c.query("INSERT INTO table_bookings (zone_id, booth_id, starts_at, ends_at, comment, status) VALUES ($1,NULL,$2,$3,$4,'blocked')", [zoneId, v.startsAt, v.endsAt, v.note]);
        }
      });
    }
    await audit(u.id, "block.create", String(kind), v.boothId ?? v.target);
  } catch (e) {
    if (code(e) === "23P01") go(back, { e: "На это время уже есть бронь или закрытие." });
    if (code(e) === "23503") go(back, { e: "Зона, кабинка или зал не найдены." });
    console.error("[block.create]", e instanceof Error ? e.message : e);
    go(back, { e: "Не удалось закрыть время." });
  }
  go(back, { m: "saved" });
}

export async function deleteBlockAction(fd: FormData): Promise<void> {
  const u = await venue(); const id = fd.get("id"); const kind = fd.get("kind");
  const back = String(fd.get("back") ?? "/admin/bookings").startsWith("/admin/") ? String(fd.get("back")) : "/admin/bookings";
  if (!isUuid(id)) go(back, { m: "e_invalid" });
  await query(`DELETE FROM ${kind === "event" ? "event_bookings" : "table_bookings"} WHERE id = $1 AND status = 'blocked'`, [id]);
  await audit(u.id, "block.delete", String(kind), id as string);
  go(back, { m: "deleted" });
}

// ───────── Банкеты и садақа ─────────
export async function savePackageAction(fd: FormData): Promise<void> {
  const u = await venue(); const id = String(fd.get("id") ?? ""); const kind = fd.get("kind");
  if ((id && !isUuid(id)) || (!id && kind !== "banquet" && kind !== "sadaqa")) go("/admin", { m: "e_invalid" });
  const here = id ? `/admin/packages/${id}` : `/admin/packages/new?kind=${kind}`;
  const v = ok(here, parsePackage(formToRecord(fd)));
  const args = [v.name, v.subtitle, v.price, v.maxGuests, v.hallId, JSON.stringify(v.sections), v.internalNote, v.sortOrder, v.status];
  try {
    let pid = id;
    if (id) await query("UPDATE banquet_packages SET name=$2, subtitle=$3, price_per_person_tzs=$4, max_guests=$5, hall_id=$6, sections=$7::jsonb, internal_note=$8, sort_order=$9, status=$10 WHERE id=$1", [id, ...args]);
    else pid = (await query<{ id: string }>("INSERT INTO banquet_packages (name, subtitle, price_per_person_tzs, max_guests, hall_id, sections, internal_note, sort_order, status, kind) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10) RETURNING id", [...args, kind]))[0].id;
    await audit(u.id, id ? "package.update" : "package.create", "package", pid, { name: v.name, price: v.price });
    go(`/admin/packages/${pid}`, { m: id ? "saved" : "created" });
  } catch (e) {
    if (isRedirect(e)) throw e;
    if (code(e) === "23503") go(here, { e: "Выбранный зал не найден." });
    console.error("[package.save]", e instanceof Error ? e.message : e);
    go(here, { e: "Не удалось сохранить предложение." });
  }
}

export async function saveHallAction(fd: FormData): Promise<void> {
  const u = await venue(); const id = fd.get("id"); const name = String(fd.get("name") ?? "").trim().slice(0, 80);
  const back = String(fd.get("back") ?? "/admin/banquets").startsWith("/admin/") ? String(fd.get("back")) : "/admin/banquets";
  if (!isUuid(id) || !name) go(back, { e: "Укажите название зала." });
  await query("UPDATE event_halls SET name = $2, is_available = $3 WHERE id = $1", [id, name, fd.get("is_available") === "on"]);
  await audit(u.id, "hall.update", "hall", id as string);
  go(back, { m: "saved" });
}

export async function setEventHallAvailabilityAction(fd: FormData): Promise<void> {
  const u = await venue();
  const id = fd.get("id");
  const value = fd.get("available");
  if (!isUuid(id) || (value !== "true" && value !== "false")) go("/admin/calendar", { e: "Некорректные данные зала." });
  const hall = (await query<{ id: string }>("SELECT id FROM event_halls WHERE id = $1 AND EXISTS (SELECT 1 FROM banquet_packages WHERE hall_id = $1 AND kind IN ('banquet','sadaqa'))", [id]))[0];
  if (!hall) go("/admin/calendar", { e: "Общий зал не найден." });
  await query("UPDATE event_halls SET is_available = $2 WHERE id = $1", [id, value === "true"]);
  await audit(u.id, "hall.availability", "hall", id as string, { is_available: value === "true" });
  go("/admin/calendar", { m: "saved" });
}

// ───────── Галереи ─────────
export async function saveGalleryAction(fd: FormData): Promise<void> {
  const u = await content(); const id = String(fd.get("id") ?? "");
  if (id && !isUuid(id)) go("/admin/galleries", { m: "e_invalid" });
  const here = id ? `/admin/galleries/${id}` : "/admin/galleries/new";
  const v = ok(here, parseGallery(formToRecord(fd)));
  try {
    let gid = id;
    if (id) await query("UPDATE galleries SET name=$2, description=$3, sort_order=$4, status=$5 WHERE id=$1", [id, v.name, v.description, v.sortOrder, v.status]);
    else {
      const slug = `g-${Date.now().toString(36)}`;
      gid = (await query<{ id: string }>("INSERT INTO galleries (slug, name, description, sort_order, status) VALUES ($1,$2,$3,$4,$5) RETURNING id", [slug, v.name, v.description, v.sortOrder, v.status]))[0].id;
    }
    await audit(u.id, id ? "gallery.update" : "gallery.create", "gallery", gid, { name: v.name });
    go(`/admin/galleries/${gid}`, { m: id ? "saved" : "created" });
  } catch (e) {
    if (isRedirect(e)) throw e;
    console.error("[gallery.save]", e instanceof Error ? e.message : e);
    go(here, { e: "Не удалось сохранить галерею." });
  }
}

export async function sendTelegramTestAction(): Promise<void> {
  await content();
  const r = await notify("test", "✅ Тестовое сообщение CREDO: уведомления работают.");
  go("/admin/telegram", r.ok ? { m: "saved" } : { e: r.skipped ? "Telegram не настроен: добавьте TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID в переменные окружения." : "Не удалось отправить сообщение. Проверьте токен и chat id." });
}
