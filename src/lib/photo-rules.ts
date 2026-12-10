// Правила для фотографий. Чистая логика: используется и в браузере, и на сервере, и в тестах.
export const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;     // размер файла, который уходит в хранилище (после сжатия в браузере)
export const MAX_ORIGINAL_BYTES = 25 * 1024 * 1024;   // размер исходного файла с телефона или компьютера
export const MAX_PHOTOS_PER_DISH = 40;
export const MAX_PHOTOS_PER_TARGET = 100;
export const MAX_SIDE_PX = 2000;
export const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";

export type PhotoKind = "dish" | "category" | "zone" | "booth" | "package" | "gallery" | "site";
export const SITE_KEYS = ["hero", "logo-light", "logo-dark", "favicon"] as const;
export type SiteKey = (typeof SITE_KEYS)[number];
const FOLDER = { dish: "dishes", category: "categories", zone: "zones", booth: "booths", package: "packages", gallery: "galleries" } as const;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export function checkFile(f: { type: string; size: number }, max = MAX_ORIGINAL_BYTES): string | null {
  if (!(ALLOWED_TYPES as readonly string[]).includes(f.type)) return "Допустимы только изображения JPG, PNG или WebP.";
  if (f.size <= 0) return "Файл пустой.";
  if (f.size > max) return `Файл слишком большой (максимум ${Math.round(max / 1024 / 1024)} МБ).`;
  return null;
}

/** Определяет тип по первым байтам файла, а не по заявленному типу. */
export function sniffImage(b: Uint8Array): (typeof ALLOWED_TYPES)[number] | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

export const uploadPrefix = (kind: PhotoKind, id: string) => (kind === "site" ? `site/${id}/` : `${FOLDER[kind]}/${id}/`);

/** Путь, который браузер просит у сервера для загрузки: только <папка>/<uuid>/файл или site/<ключ>/файл. */
export function pathAllowed(pathname: string): boolean {
  if (pathname.includes("..")) return false;
  return new RegExp(`^(dishes|categories|zones|booths|packages|galleries)/${UUID}/[A-Za-z0-9._-]{1,120}$`, "i").test(pathname)
    || new RegExp(`^site/(${SITE_KEYS.join("|")})/[A-Za-z0-9._-]{1,120}$`).test(pathname);
}

/** Проверяет, что ссылка действительно указывает на наше хранилище Vercel Blob и на ожидаемую папку. */
export function blobPathFromUrl(url: string, prefix: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || !u.hostname.endsWith(BLOB_HOST_SUFFIX) || u.username || u.password) return null;
  let path: string;
  try { path = decodeURIComponent(u.pathname).replace(/^\//, ""); } catch { return null; }
  return path.startsWith(prefix) && !path.includes("..") && path.length > prefix.length ? path : null;
}
