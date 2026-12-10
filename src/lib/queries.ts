import { query } from "@/lib/db";

export interface SocialLink { label: string; url: string }

export interface SiteSettings {
  restaurantName: string;
  tagline: string;
  phone: string | null;
  address: string | null;
  whatsappNumber: string | null;
  instagramUrl: string | null;
  socialLinks: SocialLink[];
  mapUrl: string | null;
  contactText: string | null;
  heroTitle: string;
  heroText: string;
  heroImageUrl: string | null;
  aboutText: string;
  logoLightUrl: string | null;
  restaurantOpen: boolean;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
}

export interface HomeCategory { id: string; slug: string; name: string; name_alt: string | null; description: string | null; cover_url: string | null; dish_count: number }
export interface HomeDish { id: string; name: string; name_alt: string | null; price_tzs: number; description: string | null; availability: string; image_url: string | null }
export interface PackageSection { key: string; title: string; note?: string; items: string[] }
export interface HomePackage { id: string; kind: "banquet" | "sadaqa"; name: string; subtitle: string | null; price_per_person_tzs: number; max_guests: number; sections: PackageSection[]; photos: { url: string; caption: string | null }[] }
export interface GalleryImage { id: string; url: string; caption: string | null }
export interface WorkingDay { day_of_week: number; opens_at: string | null; closes_at: string | null; is_closed: boolean }

/** Любая ошибка БД не должна ронять страницу и не раскрывается посетителю. */
async function safe<T>(label: string, fallback: T, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[queries:${label}]`, e instanceof Error ? e.message : e);
    return fallback;
  }
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const bool = (v: unknown, d: boolean): boolean => (typeof v === "boolean" ? v : d);

export async function getSettings(): Promise<SiteSettings> {
  const rows = await safe("settings", [] as { key: string; value: unknown }[], () =>
    query<{ key: string; value: unknown }>("SELECT key, value FROM site_settings"));
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
  const address = str(m.address);
  return {
    restaurantName: str(m.restaurant_name) ?? "CREDO",
    tagline: str(m.tagline) ?? "Вкусно. Уютно. Для Вас!",
    phone: str(m.phone),
    address,
    whatsappNumber: str(m.whatsapp_number),
    instagramUrl: str(m.instagram_url),
    socialLinks: Array.isArray(m.social_links)
      ? (m.social_links as unknown[]).flatMap((x) => {
          const o = x as { label?: unknown; url?: unknown };
          return str(o?.label) && str(o?.url) ? [{ label: str(o.label)!, url: str(o.url)! }] : [];
        })
      : [],
    mapUrl: str(m.map_url),
    contactText: str(m.contact_text),
    heroTitle: str(m.hero_title) ?? "Вкусно. Уютно. Для Вас!",
    heroText: str(m.hero_text) ?? `Ресторан${address ? ` на ${address}` : ""}: кухня, банкеты, садақа и бронирование кабинок.`,
    heroImageUrl: str(m.hero_image_url),
    aboutText: str(m.about_text) ??
      "CREDO — ресторан на двух этажах с балконной зоной и кабинками. Мы принимаем гостей в зале, готовим с доставкой и самовывозом, проводим банкеты до 96 гостей и садақа до 180 гостей.",
    logoLightUrl: str(m.logo_light_url),
    restaurantOpen: bool(m.restaurant_open, true),
    deliveryEnabled: bool(m.delivery_enabled, true),
    pickupEnabled: bool(m.pickup_enabled, true),
  };
}

export function getHomeCategories() {
  return safe("categories", [] as HomeCategory[], () =>
    query<HomeCategory>(
      `SELECT c.id, c.slug, c.name, c.name_alt, c.description, m.url AS cover_url,
              count(d.id)::int AS dish_count
       FROM categories c
       LEFT JOIN media m ON m.id = c.cover_media_id
       LEFT JOIN dishes d ON d.category_id = c.id AND d.status = 'published'
       WHERE c.status = 'published' AND c.parent_id IS NULL
       GROUP BY c.id, m.url
       HAVING count(d.id) > 0
       ORDER BY c.sort_order, c.name`));
}

export function getPopularDishes() {
  return safe("popular", [] as HomeDish[], () =>
    query<HomeDish>(
      `SELECT d.id, d.name, d.name_alt, d.price_tzs, d.description, d.availability, img.url AS image_url
       FROM dishes d
       LEFT JOIN LATERAL (
         SELECT m.url FROM dish_images di JOIN media m ON m.id = di.media_id
         WHERE di.dish_id = d.id ORDER BY di.is_main DESC, di.sort_order LIMIT 1
       ) img ON true
       WHERE d.status = 'published' AND d.is_popular
       ORDER BY d.sort_order, d.name LIMIT 8`));
}

export function getPackages() {
  return safe("packages", [] as HomePackage[], () =>
    query<HomePackage>(
      `SELECT p.id, p.kind, p.name, p.subtitle, p.price_per_person_tzs, p.max_guests, p.sections,
              COALESCE((SELECT json_agg(json_build_object('url', m.url, 'caption', i.caption) ORDER BY i.sort_order, i.id)
                        FROM package_images i JOIN media m ON m.id = i.media_id WHERE i.package_id = p.id), '[]'::json) AS photos
       FROM banquet_packages p WHERE p.status = 'published' ORDER BY p.kind, p.sort_order`));
}

export function getGalleryImages(gallerySlug: string, limit = 8) {
  return safe(`gallery:${gallerySlug}`, [] as GalleryImage[], () =>
    query<GalleryImage>(
      `SELECT gi.id, m.url, gi.caption
       FROM gallery_images gi
       JOIN galleries g ON g.id = gi.gallery_id AND g.status = 'published'
       JOIN media m ON m.id = gi.media_id
       WHERE g.slug = $1 AND gi.status = 'published'
       ORDER BY gi.sort_order, gi.created_at LIMIT $2`, [gallerySlug, limit]));
}

/** Последние фото из всех опубликованных галерей, кроме интерьера. */
export function getRecentGalleryImages(limit = 8) {
  return safe("gallery:recent", [] as GalleryImage[], () =>
    query<GalleryImage>(
      `SELECT gi.id, m.url, gi.caption
       FROM gallery_images gi
       JOIN galleries g ON g.id = gi.gallery_id AND g.status = 'published'
       JOIN media m ON m.id = gi.media_id
       WHERE gi.status = 'published' AND g.slug <> 'interior'
       ORDER BY gi.created_at DESC LIMIT $1`, [limit]));
}

export function getWorkingHours() {
  return safe("hours", [] as WorkingDay[], () =>
    query<WorkingDay>(
      `SELECT day_of_week, to_char(opens_at, 'HH24:MI') AS opens_at, to_char(closes_at, 'HH24:MI') AS closes_at, is_closed
       FROM working_hours ORDER BY (day_of_week + 6) % 7`));
}
