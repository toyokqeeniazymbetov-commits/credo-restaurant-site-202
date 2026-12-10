import { del } from "@vercel/blob";
import { query } from "@/lib/db";

/**
 * Удаляет записи media (и сами файлы в Vercel Blob), если на них больше никто не ссылается.
 * Записи в БД удаляются первыми, поэтому сайт никогда не покажет ссылку на уже удалённый файл.
 * Если удаление файла не удалось, в логе остаётся ссылка (файл-«сирота» можно удалить вручную).
 */
export async function deleteMediaIfUnused(ids: (string | null | undefined)[]): Promise<void> {
  const list = ids.filter((x): x is string => Boolean(x));
  if (!list.length) return;
  const rows = await query<{ url: string }>(
    `DELETE FROM media m WHERE m.id = ANY($1::uuid[])
       AND NOT EXISTS (SELECT 1 FROM dish_images x WHERE x.media_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM categories x WHERE x.cover_media_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM gallery_images x WHERE x.media_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM package_images x WHERE x.media_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM zone_images x WHERE x.media_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM booth_images x WHERE x.media_id = m.id)
     RETURNING m.url`, [list]);
  if (!rows.length) return;
  try {
    await del(rows.map((r) => r.url));
  } catch (e) {
    console.error("[media.del] файлы не удалены из Blob:", rows.map((r) => r.url).join(", "), e instanceof Error ? e.message : e);
  }
}
