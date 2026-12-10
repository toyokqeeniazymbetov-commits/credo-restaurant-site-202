"use server";

import { del, head } from "@vercel/blob";
import { audit } from "@/lib/auth/audit";
import { actionUser } from "@/lib/auth/guard";
import { query, withTransaction } from "@/lib/db";
import { deleteMediaIfUnused } from "@/lib/admin/media";
import { isUuid, reorderIds } from "@/lib/admin/util";
import { LINKS, PACKAGE_SUBS, SITE_SETTING_KEY, type LinkKind } from "@/lib/admin/photo-config";
import { ALLOWED_TYPES, blobPathFromUrl, MAX_UPLOAD_BYTES, SITE_KEYS, sniffImage, uploadPrefix, type PhotoKind, type SiteKey } from "@/lib/photo-rules";

export type PhotoResult = { ok: true } | { error: string };
const fail = (error: string): PhotoResult => ({ error });
const isKind = (k: unknown): k is PhotoKind => k === "category" || k === "site" || (typeof k === "string" && k in LINKS);
const validTarget = (kind: PhotoKind, id: unknown) => (kind === "site" ? (SITE_KEYS as readonly string[]).includes(id as string) : isUuid(id));
const NO_ACCESS = "Нет доступа или сессия истекла. Войдите заново.";

async function editor() {
  return actionUser("content.manage"); // null → нет сессии или нет права
}

/**
 * Регистрирует файл, уже загруженный браузером в Vercel Blob: проверяет ссылку, тип, размер и реальное содержимое,
 * затем сохраняет ссылку в PostgreSQL. Любой «чужой» или повреждённый файл удаляется из хранилища.
 * Блюдо/кабинка/зал/банкет/галерея: добавляет фото (или заменяет replaceId). Категория и изображения сайта: заменяют единственное фото.
 */
export async function registerPhotoAction(input: { kind: PhotoKind; targetId: string; url: string; replaceId?: string; sub?: string }): Promise<PhotoResult> {
  const user = await editor();
  if (!user) return fail(NO_ACCESS);
  const { kind, targetId, url, replaceId, sub } = input;
  if (!isKind(kind) || !validTarget(kind, targetId) || (replaceId !== undefined && !isUuid(replaceId))) return fail("Некорректный запрос.");
  if (!blobPathFromUrl(url, uploadPrefix(kind, targetId))) return fail("Ссылка на файл не принадлежит хранилищу сайта.");
  const packageSub = kind === "package" && sub && sub in PACKAGE_SUBS ? sub : "general";

  const reject = async (msg: string) => { try { await del(url); } catch { /* файл мог не успеть появиться */ } return fail(msg); };

  try {
    const meta = await head(url);
    if (!(ALLOWED_TYPES as readonly string[]).includes(meta.contentType)) return reject("Допустимы только изображения JPG, PNG или WebP.");
    if (meta.size > MAX_UPLOAD_BYTES) return reject("Файл слишком большой.");
    const res = await fetch(url, { headers: { Range: "bytes=0-15" } });
    const bytes = new Uint8Array((await res.arrayBuffer()).slice(0, 16));
    const real = sniffImage(bytes);
    if (!real) return reject("Файл не является изображением JPG, PNG или WebP.");

    const result = await withTransaction(async (c) => {
      const parentTable = kind === "category" ? "categories" : kind === "site" ? null : LINKS[kind as LinkKind].parent;
      if (parentTable) {
        const exists = await c.query(`SELECT 1 FROM ${parentTable} WHERE id = $1 FOR UPDATE`, [targetId]);
        if (!exists.rows.length) return { error: "Объект не найден." };
      }
      const m = await c.query<{ id: string }>(
        "INSERT INTO media (url, pathname, content_type, size_bytes, uploaded_by) VALUES ($1,$2,$3,$4,$5) RETURNING id",
        [url, blobPathFromUrl(url, uploadPrefix(kind, targetId)), real, meta.size, user.id]);
      const mediaId = m.rows[0].id;
      let oldMedia: string | null = null;

      if (kind === "category") {
        const old = await c.query<{ cover_media_id: string | null }>("SELECT cover_media_id FROM categories WHERE id = $1", [targetId]);
        oldMedia = old.rows[0].cover_media_id;
        await c.query("UPDATE categories SET cover_media_id = $2 WHERE id = $1", [targetId, mediaId]);
      } else if (kind === "site") {
        const key = SITE_SETTING_KEY[targetId as SiteKey];
        const old = await c.query<{ id: string }>("SELECT m.id FROM media m JOIN site_settings s ON s.value = to_jsonb(m.url) WHERE s.key = $1", [key]);
        oldMedia = old.rows[0]?.id ?? null;
        await c.query("INSERT INTO site_settings (key, value, updated_by) VALUES ($1, to_jsonb($2::text), $3) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by", [key, url, user.id]);
      } else {
        const l = LINKS[kind as LinkKind];
        if (replaceId) {
          const old = await c.query<{ media_id: string }>(`SELECT media_id FROM ${l.table} WHERE id = $1 AND ${l.fk} = $2 FOR UPDATE`, [replaceId, targetId]);
          if (!old.rows.length) return { error: "Заменяемое фото не найдено." };
          oldMedia = old.rows[0].media_id;
          await c.query(`UPDATE ${l.table} SET media_id = $2 WHERE id = $1`, [replaceId, mediaId]);
        } else {
          const st = await c.query<{ n: number; next: number }>(`SELECT count(*)::int AS n, COALESCE(max(sort_order), 0)::int + 10 AS next FROM ${l.table} WHERE ${l.fk} = $1`, [targetId]);
          if (st.rows[0].n >= l.max) return { error: `Можно загрузить не более ${l.max} фото.` };
          if (kind === "dish") await c.query("INSERT INTO dish_images (dish_id, media_id, sort_order, is_main) VALUES ($1,$2,$3,$4)", [targetId, mediaId, st.rows[0].next, st.rows[0].n === 0]);
          else if (kind === "package") await c.query("INSERT INTO package_images (package_id, media_id, sort_order, kind) VALUES ($1,$2,$3,$4)", [targetId, mediaId, st.rows[0].next, packageSub]);
          else await c.query(`INSERT INTO ${l.table} (${l.fk}, media_id, sort_order) VALUES ($1,$2,$3)`, [targetId, mediaId, st.rows[0].next]);
        }
      }
      return { ok: true as const, oldMedia };
    });

    if ("error" in result) return reject(result.error ?? "Не удалось сохранить фото.");
    await deleteMediaIfUnused([result.oldMedia]);
    await audit(user.id, replaceId || kind === "category" || kind === "site" ? "photo.replace" : "photo.add", kind, targetId);
    return { ok: true };
  } catch (e) {
    console.error("[photo.register]", e instanceof Error ? e.message : e);
    return reject("Не удалось сохранить фото. Попробуйте ещё раз.");
  }
}

/** Удаляет только фото (ссылку и файл). Блюдо, кабинка, категория и т.д. остаются. */
export async function deletePhotoAction(input: { kind: PhotoKind; targetId: string; photoId: string }): Promise<PhotoResult> {
  const user = await editor();
  if (!user) return fail(NO_ACCESS);
  const { kind, targetId, photoId } = input;
  if (!isKind(kind) || !validTarget(kind, targetId) || (kind !== "site" && !isUuid(photoId))) return fail("Некорректный запрос.");
  try {
    let mediaId: string | null = null;
    if (kind === "category") {
      const r = await query<{ cover_media_id: string | null }>("UPDATE categories c SET cover_media_id = NULL FROM categories o WHERE c.id = $1 AND o.id = c.id AND o.cover_media_id = $2 RETURNING o.cover_media_id", [targetId, photoId]);
      mediaId = r[0]?.cover_media_id ?? null;
    } else if (kind === "site") {
      const key = SITE_SETTING_KEY[targetId as SiteKey];
      const r = await query<{ id: string }>("SELECT m.id FROM media m JOIN site_settings s ON s.value = to_jsonb(m.url) WHERE s.key = $1", [key]);
      await query("UPDATE site_settings SET value = 'null'::jsonb, updated_by = $2 WHERE key = $1", [key, user.id]);
      mediaId = r[0]?.id ?? "none";
      if (mediaId === "none") return { ok: true };
    } else {
      const l = LINKS[kind as LinkKind];
      mediaId = await withTransaction(async (c) => {
        const r = await c.query<{ media_id: string; is_main?: boolean }>(`DELETE FROM ${l.table} WHERE id = $1 AND ${l.fk} = $2 RETURNING media_id${l.main ? ", is_main" : ""}`, [photoId, targetId]);
        if (!r.rows.length) return null;
        if (l.main && r.rows[0].is_main) // следующее фото становится главным
          await c.query("UPDATE dish_images SET is_main = true WHERE id = (SELECT id FROM dish_images WHERE dish_id = $1 ORDER BY sort_order, id LIMIT 1)", [targetId]);
        return r.rows[0].media_id;
      });
    }
    if (!mediaId) return fail("Фото не найдено: возможно, оно уже удалено.");
    await deleteMediaIfUnused([mediaId]);
    await audit(user.id, "photo.delete", kind, targetId);
    return { ok: true };
  } catch (e) {
    console.error("[photo.delete]", e instanceof Error ? e.message : e);
    return fail("Не удалось удалить фото.");
  }
}

export async function setMainPhotoAction(input: { targetId: string; photoId: string }): Promise<PhotoResult> {
  const user = await editor();
  if (!user) return fail(NO_ACCESS);
  if (!isUuid(input.targetId) || !isUuid(input.photoId)) return fail("Некорректный запрос.");
  try {
    const ok = await withTransaction(async (c) => {
      const has = await c.query("SELECT 1 FROM dish_images WHERE id = $1 AND dish_id = $2", [input.photoId, input.targetId]);
      if (!has.rows.length) return false;
      await c.query("UPDATE dish_images SET is_main = false WHERE dish_id = $1", [input.targetId]);
      await c.query("UPDATE dish_images SET is_main = true WHERE id = $1", [input.photoId]);
      return true;
    });
    return ok ? { ok: true } : fail("Фото не найдено.");
  } catch (e) {
    console.error("[photo.main]", e instanceof Error ? e.message : e);
    return fail("Не удалось изменить главное фото.");
  }
}

export async function movePhotoAction(input: { kind?: LinkKind; targetId: string; photoId: string; dir: "up" | "down" }): Promise<PhotoResult> {
  const user = await editor();
  if (!user) return fail(NO_ACCESS);
  const kind: LinkKind = input.kind && input.kind in LINKS ? input.kind : "dish";
  if (!isUuid(input.targetId) || !isUuid(input.photoId) || (input.dir !== "up" && input.dir !== "down")) return fail("Некорректный запрос.");
  const l = LINKS[kind];
  try {
    await withTransaction(async (c) => {
      const r = await c.query<{ id: string }>(`SELECT id FROM ${l.table} WHERE ${l.fk} = $1 ORDER BY sort_order, id FOR UPDATE`, [input.targetId]);
      const order = reorderIds(r.rows.map((x) => x.id), input.photoId, input.dir);
      for (let i = 0; i < order.length; i++) await c.query(`UPDATE ${l.table} SET sort_order = $2 WHERE id = $1`, [order[i], (i + 1) * 10]);
    });
    return { ok: true };
  } catch (e) {
    console.error("[photo.move]", e instanceof Error ? e.message : e);
    return fail("Не удалось изменить порядок.");
  }
}

/** Подпись к фото (кабинки, залы, банкеты, галереи). */
export async function setCaptionAction(input: { kind: LinkKind; targetId: string; photoId: string; caption: string }): Promise<PhotoResult> {
  const user = await editor();
  if (!user) return fail(NO_ACCESS);
  if (!(input.kind in LINKS) || input.kind === "dish" || !isUuid(input.targetId) || !isUuid(input.photoId)) return fail("Некорректный запрос.");
  const caption = String(input.caption ?? "").trim().slice(0, 200) || null;
  const l = LINKS[input.kind];
  try {
    const r = await query(`UPDATE ${l.table} SET caption = $3 WHERE id = $1 AND ${l.fk} = $2 RETURNING id`, [input.photoId, input.targetId, caption]);
    return r.length ? { ok: true } : fail("Фото не найдено.");
  } catch (e) {
    console.error("[photo.caption]", e instanceof Error ? e.message : e);
    return fail("Не удалось сохранить подпись.");
  }
}
