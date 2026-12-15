import { query, withTransaction } from "@/lib/db";
import type { EventBookingInput, TableBookingInput } from "./parse";
import { fmtRangeRu } from "./time";

export interface PhotoRef { url: string; caption: string | null }
export interface PublicBooth { id: string; name: string; number: string | null; capacity: number; entry_fee_tzs: number; description: string | null; isAvailable: boolean; images: PhotoRef[] }
export interface PublicHallTable { id: string; table_number: number; is_available: boolean }
export interface PublicZone { id: string; kind: string; slug: string; name: string; description: string | null; capacity: number | null; images: PhotoRef[]; booths: PublicBooth[]; hall: { tableCount: number; guestsPerTable: number; tables: PublicHallTable[] } | null }

const IMG = (table: string, fk: string, alias: string) => `COALESCE((SELECT json_agg(json_build_object('url', m.url, 'caption', i.caption) ORDER BY i.sort_order, i.id)
  FROM ${table} i JOIN media m ON m.id = i.media_id WHERE i.${fk} = ${alias}.id), '[]'::json)`;

export async function getBookableZones(): Promise<PublicZone[]> {
  const zones = await query<Omit<PublicZone, "booths">>(
    `SELECT z.id, z.kind, z.slug, z.name, z.description, z.capacity, ${IMG("zone_images", "zone_id", "z")} AS images
     FROM zones z WHERE z.is_available AND z.kind <> 'second_floor' ORDER BY z.sort_order`);
  const booths = await query<PublicBooth & { zone_id: string }>(
    `SELECT b.id, b.zone_id, b.name, b.number, b.capacity, b.entry_fee_tzs, b.description, b.is_available AS "isAvailable", ${IMG("booth_images", "booth_id", "b")} AS images
     FROM booths b WHERE b.is_active ORDER BY b.sort_order, b.name`);
  const settings = await query<{ zone_id: string; table_count: number; guests_per_table: number }>(
    "SELECT zone_id, table_count, guests_per_table FROM hall_settings");
  const tables = await query<PublicHallTable & { zone_id: string }>(
    "SELECT id, zone_id, table_number, is_available FROM hall_tables WHERE is_active ORDER BY table_number");
  return zones.map((z) => {
    const setting = settings.find((x) => x.zone_id === z.id);
    return {
      ...z,
      booths: booths.filter((b) => b.zone_id === z.id),
      hall: setting ? {
        tableCount: setting.table_count,
        guestsPerTable: setting.guests_per_table,
        tables: tables.filter((t) => t.zone_id === z.id),
      } : null,
    };
  });
}

/** Занятые ресурсы (id кабинок или зоны) на выбранное время. */
export async function busyResources(zoneId: string, startsAt: string, endsAt: string): Promise<string[]> {
  const rows = await query<{ rid: string }>(
    `SELECT DISTINCT COALESCE(booth_id, zone_id)::text AS rid FROM table_bookings
     WHERE zone_id = $1 AND status IN ('pending','confirmed','blocked') AND tstzrange(starts_at, ends_at, '[)') && tstzrange($2::timestamptz, $3::timestamptz, '[)')`,
    [zoneId, startsAt, endsAt]);
  return rows.map((r) => r.rid);
}

/** Занятые столы общего зала на выбранное время. */
export async function busyHallTables(zoneId: string, startsAt: string, endsAt: string): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `SELECT ht.id
     FROM hall_tables ht
     WHERE ht.zone_id = $1 AND ht.is_active
       AND (
         EXISTS (
           SELECT 1
           FROM table_booking_hall_tables a
           JOIN table_bookings b ON b.id = a.booking_id
           WHERE a.hall_table_id = ht.id
             AND b.status IN ('pending','confirmed','blocked')
             AND tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange($2::timestamptz,$3::timestamptz,'[)')
         )
         OR EXISTS (
           SELECT 1 FROM table_bookings b
           WHERE b.zone_id = ht.zone_id AND b.booth_id IS NULL
             AND b.hall_table_count IS NULL
             AND b.status IN ('pending','confirmed','blocked')
             AND tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange($2::timestamptz,$3::timestamptz,'[)')
         )
       )
     ORDER BY ht.id`,
    [zoneId, startsAt, endsAt]
  );
  return rows.map((r) => r.id);
}

export type CreateTable = { ok: true; id: string; duplicate: boolean } | { ok: false; error: string };

export async function createTableBooking(i: TableBookingInput): Promise<CreateTable> {
  const dup = await query<{ id: string }>("SELECT id FROM table_bookings WHERE idempotency_key = $1", [i.idempotencyKey]);
  if (dup[0]) return { ok: true, id: dup[0].id, duplicate: true };
  const [open] = await query<{ value: unknown }>("SELECT value FROM site_settings WHERE key = 'restaurant_open'");
  if (open?.value === false) return { ok: false, error: "Ресторан временно закрыт, бронирование сейчас недоступно." };

  try {
    return await withTransaction<CreateTable>(async (c) => {
      const z = (await c.query<{ id: string; capacity: number | null; is_available: boolean }>(
        "SELECT id, capacity, is_available FROM zones WHERE id = $1", [i.zoneId]
      )).rows[0];
      if (!z || !z.is_available) return { ok: false, error: "Эта зона сейчас недоступна для бронирования." };

      if (i.hallTableIds.length) {
        await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [i.zoneId]);

        const setting = (await c.query<{ table_count: number; guests_per_table: number }>(
          "SELECT table_count, guests_per_table FROM hall_settings WHERE zone_id = $1", [i.zoneId]
        )).rows[0];
        if (!setting) return { ok: false, error: "Общий зал пока не настроен для бронирования." };

        const minimum = Math.ceil(i.guests / setting.guests_per_table);
        if (i.hallTableIds.length < minimum) {
          return { ok: false, error: `Для ${i.guests} гостей необходимо выбрать минимум ${minimum} стол(а).` };
        }
        if (i.hallTableIds.length > setting.table_count) {
          return { ok: false, error: "Выбрано слишком много столов." };
        }

        const selected = (await c.query<{ id: string }>(
          "SELECT id FROM hall_tables WHERE zone_id = $1 AND id = ANY($2::uuid[]) AND is_active AND is_available",
          [i.zoneId, i.hallTableIds]
        )).rows;
        if (selected.length !== i.hallTableIds.length) {
          return { ok: false, error: "Один из выбранных столов уже недоступен. Обновите доступность." };
        }

        const zoneBlock = await c.query(
          `SELECT id FROM table_bookings
           WHERE zone_id = $1 AND booth_id IS NULL AND hall_table_count IS NULL
             AND status IN ('pending','confirmed','blocked')
             AND tstzrange(starts_at,ends_at,'[)') && tstzrange($2::timestamptz,$3::timestamptz,'[)')
           LIMIT 1`,
          [i.zoneId, i.startsAt, i.endsAt]
        );
        if (zoneBlock.rows.length) return { ok: false, error: "Весь зал закрыт на это время. Выберите другой интервал." };

        const overlap = await c.query(
          `SELECT a.hall_table_id
           FROM table_booking_hall_tables a
           JOIN table_bookings b ON b.id = a.booking_id
           WHERE a.hall_table_id = ANY($1::uuid[])
             AND b.status IN ('pending','confirmed','blocked')
             AND tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange($2::timestamptz,$3::timestamptz,'[)')
           LIMIT 1`,
          [i.hallTableIds, i.startsAt, i.endsAt]
        );
        if (overlap.rows.length) return { ok: false, error: "Один из выбранных столов уже забронирован. Обновите доступность." };

        const ins = await c.query<{ id: string }>(
          `INSERT INTO table_bookings
           (zone_id, booth_id, hall_table_count, starts_at, ends_at, guests, customer_name, phone, comment, idempotency_key)
           VALUES ($1,NULL,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
          [i.zoneId, i.hallTableIds.length, i.startsAt, i.endsAt, i.guests, i.name, i.phone, i.comment, i.idempotencyKey]
        );
        if (!ins.rows.length) {
          const ex = await c.query<{ id: string }>("SELECT id FROM table_bookings WHERE idempotency_key = $1", [i.idempotencyKey]);
          return { ok: true, id: ex.rows[0].id, duplicate: true };
        }

        for (const tableId of i.hallTableIds) {
          await c.query(
            "INSERT INTO table_booking_hall_tables (booking_id, hall_table_id) VALUES ($1,$2)",
            [ins.rows[0].id, tableId]
          );
        }
        return { ok: true, id: ins.rows[0].id, duplicate: false };
      }

      const booths = (await c.query<{ id: string; capacity: number; is_available: boolean }>(
        "SELECT id, capacity, is_available FROM booths WHERE zone_id = $1 AND is_active", [i.zoneId]
      )).rows;
      let cap = z.capacity;
      if (booths.length) {
        const b = booths.find((x) => x.id === i.boothId);
        if (!b) return { ok: false, error: "Выберите кабинку." };
        if (!b.is_available) return { ok: false, error: "Эта кабинка сейчас недоступна." };
        cap = b.capacity;
      } else if (i.boothId) return { ok: false, error: "Кабинка не найдена." };
      else {
        const hall = (await c.query("SELECT 1 FROM hall_settings WHERE zone_id = $1", [i.zoneId])).rows[0];
        if (hall) return { ok: false, error: "Выберите столы общего зала." };
      }
      if (cap != null && i.guests > cap) return { ok: false, error: `Вместимость: до ${cap} гостей.` };

      const ins = await c.query<{ id: string }>(
        `INSERT INTO table_bookings (zone_id, booth_id, starts_at, ends_at, guests, customer_name, phone, comment, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
        [i.zoneId, booths.length ? i.boothId : null, i.startsAt, i.endsAt, i.guests, i.name, i.phone, i.comment, i.idempotencyKey]
      );
      if (!ins.rows.length) {
        const ex = await c.query<{ id: string }>("SELECT id FROM table_bookings WHERE idempotency_key = $1", [i.idempotencyKey]);
        return { ok: true, id: ex.rows[0].id, duplicate: true };
      }
      return { ok: true, id: ins.rows[0].id, duplicate: false };
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23P01") return { ok: false, error: "Это время уже занято. Выберите другое время или кабинку." };
    console.error("[booking.create]", e instanceof Error ? e.message : e);
    return { ok: false, error: "Не удалось сохранить бронирование. Попробуйте ещё раз." };
  }
}

export interface TableBookingRow { id: string; status: string; guests: number | null; customer_name: string | null; phone: string | null; comment: string | null; starts_at: Date; ends_at: Date; zone_name: string; booth_name: string | null; created_at: Date }
export async function getTableBooking(id: string): Promise<TableBookingRow | null> {
  return (await query<TableBookingRow>(
    `SELECT b.id, b.status, b.guests, b.customer_name, b.phone, b.comment, b.starts_at, b.ends_at, z.name AS zone_name, bo.name AS booth_name, b.created_at
     FROM table_bookings b JOIN zones z ON z.id = b.zone_id LEFT JOIN booths bo ON bo.id = b.booth_id WHERE b.id = $1`, [id]))[0] ?? null;
}
export const whenOf = (r: { starts_at: Date; ends_at: Date }) => fmtRangeRu(r.starts_at, r.ends_at);

// ───────── Банкеты и садақа ─────────
export interface EventPackage { id: string; kind: "banquet" | "sadaqa"; name: string; subtitle: string | null; price_per_person_tzs: number; max_guests: number; hall_id: string | null }
export async function getPublishedPackages(): Promise<EventPackage[]> {
  return query<EventPackage>("SELECT id, kind, name, subtitle, price_per_person_tzs, max_guests, hall_id FROM banquet_packages WHERE status = 'published' ORDER BY kind, sort_order");
}

export type CreateEvent = { ok: true; id: string; duplicate: boolean } | { ok: false; error: string };

export async function createEventBooking(i: EventBookingInput): Promise<CreateEvent> {
  const dup = await query<{ id: string }>("SELECT id FROM event_bookings WHERE idempotency_key = $1", [i.idempotencyKey]);
  if (dup[0]) return { ok: true, id: dup[0].id, duplicate: true };
  try {
    return await withTransaction<CreateEvent>(async (c) => {
      const p = (await c.query<EventPackage & { status: string }>("SELECT id, kind, name, price_per_person_tzs, max_guests, hall_id, status FROM banquet_packages WHERE id = $1", [i.packageId])).rows[0];
      if (!p || p.status !== "published") return { ok: false, error: "Это предложение недоступно." };
      if (!p.hall_id) return { ok: false, error: "Для этого предложения пока не назначен зал. Свяжитесь с рестораном." };
      if (i.guests > p.max_guests) return { ok: false, error: `Максимальное количество гостей для этого предложения: ${p.max_guests}.` };
      const hall = (await c.query<{ is_available: boolean }>("SELECT is_available FROM event_halls WHERE id = $1", [p.hall_id])).rows[0];
      if (!hall?.is_available) return { ok: false, error: "Зал сейчас недоступен для бронирования." };
      await c.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))",
        [p.hall_id]
      );

      const nearby = await c.query<{ id: string }>(
        `SELECT id FROM event_bookings
         WHERE hall_id = $1
           AND status IN ('pending','confirmed','blocked')
           AND starts_at < ($3::timestamptz + interval '2 hours')
           AND ends_at > ($2::timestamptz - interval '2 hours')
         LIMIT 1`,
        [p.hall_id, i.startsAt, i.endsAt]
      );

      if (nearby.rows.length) {
        return {
          ok: false,
          error: "Между банкетами необходимо оставить 2 часа на подготовку зала."
        };
      }
      // Цена и сумма считаются на сервере: цена за человека × количество гостей
      const total = p.price_per_person_tzs * i.guests;
      const ins = await c.query<{ id: string }>(
        `INSERT INTO event_bookings (hall_id, package_id, kind, package_name, event_type, starts_at, ends_at, guests, max_guests, price_per_person_tzs, estimated_total_tzs, customer_name, phone, comment, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
        [p.hall_id, p.id, p.kind, p.name, i.eventType, i.startsAt, i.endsAt, i.guests, p.max_guests, p.price_per_person_tzs, total, i.name, i.phone, i.comment, i.idempotencyKey]);
      if (!ins.rows.length) {
        const ex = await c.query<{ id: string }>("SELECT id FROM event_bookings WHERE idempotency_key = $1", [i.idempotencyKey]);
        return { ok: true, id: ex.rows[0].id, duplicate: true };
      }
      return { ok: true, id: ins.rows[0].id, duplicate: false };
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23P01") return { ok: false, error: "Зал на это время уже занят. Выберите другую дату или время." };
    console.error("[event.create]", e instanceof Error ? e.message : e);
    return { ok: false, error: "Не удалось сохранить заявку. Попробуйте ещё раз." };
  }
}

export interface EventBookingRow { id: string; kind: "banquet" | "sadaqa"; status: string; package_name: string | null; event_type: string | null; guests: number | null; price_per_person_tzs: number | null; estimated_total_tzs: number | null; customer_name: string | null; phone: string | null; comment: string | null; starts_at: Date; ends_at: Date; hall_name: string }
export async function getEventBooking(id: string): Promise<EventBookingRow | null> {
  return (await query<EventBookingRow>(
    `SELECT e.id, e.kind, e.status, e.package_name, e.event_type, e.guests, e.price_per_person_tzs, e.estimated_total_tzs, e.customer_name, e.phone, e.comment, e.starts_at, e.ends_at, h.name AS hall_name
     FROM event_bookings e JOIN event_halls h ON h.id = e.hall_id WHERE e.id = $1`, [id]))[0] ?? null;
}

/** Занятые даты зала в месяце и их интервалы (по времени Алматы). */
export async function hallBusy(hallId: string, year: number, month: number): Promise<{ date: string; from: string; to: string }[]> {
  return query<{ date: string; from: string; to: string }>(
    `SELECT to_char(starts_at AT TIME ZONE 'Asia/Almaty', 'YYYY-MM-DD') AS date, to_char(starts_at AT TIME ZONE 'Asia/Almaty', 'HH24:MI') AS "from",
            to_char(ends_at AT TIME ZONE 'Asia/Almaty', 'HH24:MI') AS "to"
     FROM event_bookings WHERE hall_id = $1 AND status IN ('pending','confirmed','blocked')
       AND starts_at >= make_timestamptz($2, $3, 1, 0, 0, 0, 'Asia/Almaty') - interval '1 day'
       AND starts_at <  make_timestamptz($2, $3, 1, 0, 0, 0, 'Asia/Almaty') + interval '32 days'
     ORDER BY starts_at`, [hallId, year, month]);
}
