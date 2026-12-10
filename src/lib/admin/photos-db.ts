import { query } from "@/lib/db";
import { LINKS, SITE_SETTING_KEY, type LinkKind } from "./photo-config";
import type { PhotoItem } from "./photo-config";
import type { SiteKey } from "@/lib/photo-rules";

export async function listPhotos(kind: LinkKind, id: string): Promise<PhotoItem[]> {
  const l = LINKS[kind];
  const cap = kind === "dish" ? "NULL::text" : "i.caption";
  const main = l.main ? "i.is_main" : "false";
  const sub = kind === "package" ? ", i.kind AS sub" : "";
  return query<PhotoItem>(
    `SELECT i.id, m.url, ${cap} AS caption, ${main} AS "isMain"${sub} FROM ${l.table} i JOIN media m ON m.id = i.media_id
     WHERE i.${l.fk} = $1 ORDER BY i.sort_order, i.id`, [id]);
}

export async function siteImage(key: SiteKey): Promise<PhotoItem[]> {
  const r = await query<{ value: unknown }>("SELECT value FROM site_settings WHERE key = $1", [SITE_SETTING_KEY[key]]);
  const url = r[0]?.value;
  return typeof url === "string" && url ? [{ id: "site", url, caption: null, isMain: true }] : [];
}
