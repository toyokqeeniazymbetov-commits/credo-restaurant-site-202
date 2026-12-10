import { query } from "@/lib/db";
import { normalize } from "@/lib/menu-logic";
import { isUuid } from "@/lib/admin/util";
import { isOrderable } from "@/lib/orderable";
import type { MenuCategory, MenuDish } from "@/lib/menu-logic";

export interface AdminCategory {
  id: string; parent_id: string | null; slug: string; name: string; name_alt: string | null; description: string | null; icon: string | null;
  sort_order: number; status: "draft" | "published" | "hidden"; allow_online_order: boolean; is_age_restricted: boolean;
  cover_media_id: string | null; cover_url: string | null; dish_count: number; published_count: number; children_count: number;
}

const CATEGORY_SQL = `
  SELECT c.id, c.parent_id, c.slug, c.name, c.name_alt, c.description, c.icon, c.sort_order, c.status, c.allow_online_order, c.is_age_restricted, c.cover_media_id,
         (SELECT m.url FROM media m WHERE m.id = c.cover_media_id) AS cover_url,
         (SELECT count(*)::int FROM dishes d WHERE d.category_id = c.id) AS dish_count,
         (SELECT count(*)::int FROM dishes d WHERE d.category_id = c.id AND d.status = 'published') AS published_count,
         (SELECT count(*)::int FROM categories k WHERE k.parent_id = c.id) AS children_count
  FROM categories c`;

/** Все категории: родители по порядку, после каждого — его подкатегории. depth = 0 | 1. */
export async function listCategories(): Promise<(AdminCategory & { depth: number })[]> {
  const all = await query<AdminCategory>(`${CATEGORY_SQL} ORDER BY c.sort_order, c.name`);
  const out: (AdminCategory & { depth: number })[] = [];
  for (const top of all.filter((c) => !c.parent_id)) {
    out.push({ ...top, depth: 0 });
    for (const ch of all.filter((c) => c.parent_id === top.id)) out.push({ ...ch, depth: 1 });
  }
  return out;
}

export async function getCategory(id: string): Promise<AdminCategory | null> {
  return (await query<AdminCategory>(`${CATEGORY_SQL} WHERE c.id = $1`, [id]))[0] ?? null;
}

export interface Option { id: string; label: string }
export async function categoryOptions(opts: { onlyTop?: boolean; excludeId?: string } = {}): Promise<Option[]> {
  const all = await listCategories();
  return all
    .filter((c) => (!opts.onlyTop || c.depth === 0) && c.id !== opts.excludeId)
    .map((c) => ({ id: c.id, label: `${c.depth ? "— " : ""}${c.name}` }));
}

export interface AdminDish {
  id: string; category_id: string | null; category_name: string | null; name: string; name_alt: string | null; price_tzs: number | null;
  description: string | null; composition: string | null; status: "draft" | "published" | "hidden"; availability: "in_stock" | "out_of_stock";
  stock_qty: number | null; is_popular: boolean; is_new: boolean; sort_order: number; needs_review: boolean; review_note: string | null;
  is_age_restricted: boolean; created_at: Date; photos: number;
}

const DISH_SQL = `
  SELECT d.id, d.category_id, c.name AS category_name, d.name, d.name_alt, d.price_tzs, d.description, d.composition, d.status, d.availability,
         d.stock_qty, d.is_popular, d.is_new, d.sort_order, d.needs_review, d.review_note, d.is_age_restricted, d.created_at,
         (SELECT count(*)::int FROM dish_images i WHERE i.dish_id = d.id) AS photos
  FROM dishes d LEFT JOIN categories c ON c.id = d.category_id`;

export async function getDish(id: string): Promise<AdminDish | null> {
  return (await query<AdminDish>(`${DISH_SQL} WHERE d.id = $1`, [id]))[0] ?? null;
}

export interface DishFilter { q?: string; category?: string; status?: string; availability?: string; flag?: string; sort?: string; dir?: string; page?: number }
export const PAGE_SIZE = 50;

const SORTS: Record<string, string> = {
  name: "d.name", price: "d.price_tzs", date: "d.created_at", order: "c.sort_order, d.sort_order, d.name",
};

export async function listDishes(f: DishFilter): Promise<{ rows: AdminDish[]; total: number }> {
  // Параметры приходят из адресной строки: всё, что не из белого списка, отбрасывается
  const category = isUuid(f.category) ? f.category : null;
  const status = ["draft", "published", "hidden"].includes(f.status ?? "") ? f.status! : null;
  const availability = ["in_stock", "out_of_stock"].includes(f.availability ?? "") ? f.availability! : null;
  const flag = ["popular", "new", "review", "noprice", "nocat", "nophoto"].includes(f.flag ?? "") ? f.flag! : null;
  const sort = SORTS[f.sort ?? ""] ?? SORTS.order;
  const dir = f.dir === "desc" ? "DESC" : "ASC";
  const orderBy = sort.includes(",") ? sort : `${sort} ${dir} NULLS LAST, d.name`;
  const rows = await query<AdminDish>(
    `${DISH_SQL}
     WHERE ($1::uuid IS NULL OR d.category_id = $1 OR c.parent_id = $1)
       AND ($2::text IS NULL OR d.status = $2) AND ($3::text IS NULL OR d.availability = $3)
       AND ($4::text IS NULL OR ($4 = 'popular' AND d.is_popular) OR ($4 = 'new' AND d.is_new) OR ($4 = 'review' AND d.needs_review)
            OR ($4 = 'nocat' AND d.category_id IS NULL) OR ($4 = 'noprice' AND d.price_tzs IS NULL)
            OR ($4 = 'nophoto' AND NOT EXISTS (SELECT 1 FROM dish_images i WHERE i.dish_id = d.id)))
     ORDER BY ${orderBy}`,
    [category, status, availability, flag]);
  // Поиск по названию, описанию и составу выполняется здесь, а не в SQL, чтобы регистр кириллицы и казахских букв не зависел от настроек БД.
  const q = normalize(f.q ?? "");
  const hit = q ? rows.filter((r) => normalize([r.name, r.name_alt, r.description, r.composition].filter(Boolean).join(" ")).includes(q)) : rows;
  const page = Math.max(1, f.page ?? 1);
  return { rows: hit.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: hit.length };
}

function toMenuDish(d: AdminDish, catAllows: boolean, catId: string, images: string[]): MenuDish {
  return {
    id: d.id, category_id: catId, name: d.name, name_alt: d.name_alt, price_tzs: d.price_tzs ?? 0, description: d.description,
    composition: d.composition, availability: d.availability, is_popular: d.is_popular, is_new: d.is_new,
    orderable: isOrderable({ onlineAllowed: catAllows && !d.is_age_restricted, availability: d.availability, price: d.price_tzs }), images,
  };
}

async function imagesOf(dishIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (!dishIds.length) return map;
  const rows = await query<{ dish_id: string; url: string }>(
    `SELECT i.dish_id, m.url FROM dish_images i JOIN media m ON m.id = i.media_id
     WHERE i.dish_id = ANY($1::uuid[]) ORDER BY i.is_main DESC, i.sort_order`, [dishIds]);
  for (const r of rows) map.set(r.dish_id, [...(map.get(r.dish_id) ?? []), r.url]);
  return map;
}

export interface Preview { categories: MenuCategory[]; dishes: MenuDish[]; total: number; published: number; title: string }

/** Предпросмотр раздела: показываются ВСЕ блюда категории (включая черновики), в том виде, в каком их увидят посетители. */
export async function previewCategory(id: string): Promise<Preview | null> {
  const cat = await getCategory(id);
  if (!cat) return null;
  const kids = await query<AdminCategory>(`${CATEGORY_SQL} WHERE c.parent_id = $1 ORDER BY c.sort_order, c.name`, [id]);
  const ids = [cat.id, ...kids.map((k) => k.id)];
  const dishes = await query<AdminDish>(`${DISH_SQL} WHERE d.category_id = ANY($1::uuid[]) ORDER BY d.sort_order, d.name`, [ids]);
  const imgs = await imagesOf(dishes.map((d) => d.id));
  const asMenuCat = (c: AdminCategory, parent: string | null): MenuCategory => ({
    id: c.id, parent_id: parent, slug: c.slug, name: c.name, name_alt: c.name_alt, description: c.description, cover_url: c.cover_url, sort_order: c.sort_order });
  return {
    title: cat.name,
    categories: [asMenuCat(cat, null), ...kids.map((k) => asMenuCat(k, cat.id))],
    dishes: dishes.map((d) => toMenuDish(d, cat.allow_online_order && !cat.is_age_restricted, d.category_id as string, imgs.get(d.id) ?? [])),
    total: dishes.length, published: dishes.filter((d) => d.status === "published").length,
  };
}

export async function previewDish(id: string): Promise<(Preview & { status: AdminDish["status"]; hasCategory: boolean; priceMissing: boolean }) | null> {
  const d = await getDish(id);
  if (!d) return null;
  const cat = d.category_id ? await getCategory(d.category_id) : null;
  const catId = cat?.id ?? "none";
  const imgs = await imagesOf([d.id]);
  return {
    title: d.name, status: d.status, hasCategory: Boolean(cat), priceMissing: d.price_tzs == null,
    categories: [{ id: catId, parent_id: null, slug: cat?.slug ?? "none", name: cat?.name ?? "Без категории", name_alt: null, description: null, cover_url: null, sort_order: 0 }],
    dishes: [toMenuDish(d, Boolean(cat?.allow_online_order && !cat.is_age_restricted), catId, imgs.get(d.id) ?? [])],
    total: 1, published: d.status === "published" ? 1 : 0,
  };
}

export interface DishPhoto { id: string; url: string; isMain: boolean }
export async function listDishPhotos(dishId: string): Promise<DishPhoto[]> {
  return query<DishPhoto>(
    `SELECT i.id, m.url, i.is_main AS "isMain" FROM dish_images i JOIN media m ON m.id = i.media_id
     WHERE i.dish_id = $1 ORDER BY i.sort_order, i.id`, [dishId]);
}
