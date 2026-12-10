import { query } from "@/lib/db";
import type { MenuCategory, MenuDish } from "@/lib/menu-logic";
import { isOrderable, ONLINE_ORDER_ALLOWED_SQL } from "@/lib/orderable";

/**
 * Публичное меню. Видны ТОЛЬКО опубликованные блюда в опубликованных категориях
 * (и с опубликованной родительской категорией). Черновики и скрытые позиции сюда не попадают.
 * Служебные поля (needs_review, review_note, seed_key) намеренно не выбираются.
 */
export async function getPublicMenu(): Promise<{ categories: MenuCategory[]; dishes: MenuDish[] }> {
  try {
    const categories = await query<MenuCategory>(
      `SELECT c.id, c.parent_id, c.slug, c.name, c.name_alt, c.description, m.url AS cover_url, c.sort_order
       FROM categories c
       LEFT JOIN media m ON m.id = c.cover_media_id
       LEFT JOIN categories p ON p.id = c.parent_id
       WHERE c.status = 'published' AND (c.parent_id IS NULL OR p.status = 'published')
       ORDER BY c.sort_order, c.name`);

    const rows = await query<Omit<MenuDish, "orderable"> & { online_ok: boolean }>(
      `SELECT d.id, d.category_id, d.name, d.name_alt, d.price_tzs, d.description, d.composition,
              d.availability, d.is_popular, d.is_new, ${ONLINE_ORDER_ALLOWED_SQL} AS online_ok,
              COALESCE((SELECT json_agg(m.url ORDER BY di.is_main DESC, di.sort_order)
                        FROM dish_images di JOIN media m ON m.id = di.media_id
                        WHERE di.dish_id = d.id), '[]'::json) AS images
       FROM dishes d
       JOIN categories c ON c.id = d.category_id
       LEFT JOIN categories p ON p.id = c.parent_id
       WHERE d.status = 'published' AND c.status = 'published' AND (c.parent_id IS NULL OR p.status = 'published')
       ORDER BY c.sort_order, d.sort_order, d.name`);

    const dishes: MenuDish[] = rows.map(({ online_ok, ...d }) => ({
      ...d,
      orderable: isOrderable({ onlineAllowed: online_ok, availability: d.availability, price: d.price_tzs }),
    }));
    return { categories, dishes };
  } catch (e) {
    console.error("[menu]", e instanceof Error ? e.message : e);
    return { categories: [], dishes: [] };
  }
}
