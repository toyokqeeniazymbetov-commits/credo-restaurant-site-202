// Таблицы, в которых хранятся ссылки на фото. Значения — константы кода (не пользовательский ввод), поэтому безопасны для SQL.
export const LINKS = {
  dish: { table: "dish_images", fk: "dish_id", parent: "dishes", main: true, max: 40 },
  zone: { table: "zone_images", fk: "zone_id", parent: "zones", main: false, max: 100 },
  booth: { table: "booth_images", fk: "booth_id", parent: "booths", main: false, max: 100 },
  package: { table: "package_images", fk: "package_id", parent: "banquet_packages", main: false, max: 100 },
  gallery: { table: "gallery_images", fk: "gallery_id", parent: "galleries", main: false, max: 300 },
} as const;
export type LinkKind = keyof typeof LINKS;
export const SITE_SETTING_KEY = { hero: "hero_image_url", "logo-light": "logo_light_url", "logo-dark": "logo_dark_url", favicon: "favicon_url" } as const;
export const PACKAGE_SUBS = { general: "Общие", hall: "Зал", serving: "Сервировка", table_layout: "Расстановка столов" } as const;
export type PackageSub = keyof typeof PACKAGE_SUBS;

export interface PhotoItem { id: string; url: string; caption: string | null; isMain: boolean; sub?: string }
