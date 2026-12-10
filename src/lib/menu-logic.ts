// Чистая логика меню (без зависимостей): используется и сервером, и клиентом, и тестами.

export interface MenuCategory {
  id: string; parent_id: string | null; slug: string; name: string; name_alt: string | null;
  description: string | null; cover_url: string | null; sort_order: number;
}

export interface MenuDish {
  id: string; category_id: string; name: string; name_alt: string | null; price_tzs: number;
  description: string | null; composition: string | null;
  availability: "in_stock" | "out_of_stock"; is_popular: boolean; is_new: boolean;
  /** Можно ли добавить в корзину (этап 8): категория разрешает онлайн-заказ, блюдо в наличии, цена задана. */
  orderable: boolean;
  images: string[];
}

export interface MenuSection {
  category: MenuCategory;
  dishes: MenuDish[];
  children: { category: MenuCategory; dishes: MenuDish[] }[];
}

export function normalize(s: string): string {
  return s.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
}

export function dishMatches(d: MenuDish, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const hay = normalize([d.name, d.name_alt, d.description, d.composition].filter(Boolean).join(" "));
  return normalizedQuery.split(" ").every((t) => hay.includes(t));
}

/** Собирает разделы меню (категория → подкатегории) с учётом поискового запроса. Пустые разделы не возвращаются. */
export function buildSections(categories: MenuCategory[], dishes: MenuDish[], query = ""): MenuSection[] {
  const q = normalize(query);
  const byCat = new Map<string, MenuDish[]>();
  for (const d of dishes) {
    if (!dishMatches(d, q)) continue;
    const list = byCat.get(d.category_id);
    if (list) list.push(d); else byCat.set(d.category_id, [d]);
  }
  const childrenOf = new Map<string, MenuCategory[]>();
  for (const c of categories) {
    if (!c.parent_id) continue;
    const list = childrenOf.get(c.parent_id);
    if (list) list.push(c); else childrenOf.set(c.parent_id, [c]);
  }
  const sections: MenuSection[] = [];
  for (const c of categories) {
    if (c.parent_id) continue;
    const children = (childrenOf.get(c.id) ?? [])
      .map((child) => ({ category: child, dishes: byCat.get(child.id) ?? [] }))
      .filter((x) => x.dishes.length > 0);
    const own = byCat.get(c.id) ?? [];
    if (own.length || children.length) sections.push({ category: c, dishes: own, children });
  }
  return sections;
}

export function countDishes(sections: MenuSection[]): number {
  return sections.reduce((n, s) => n + s.dishes.length + s.children.reduce((m, c) => m + c.dishes.length, 0), 0);
}

export function compositionLines(composition: string | null): string[] {
  return (composition ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
}
