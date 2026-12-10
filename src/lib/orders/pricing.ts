// Расчёт заказа ТОЛЬКО по данным базы. Названия и цены из браузера не используются.
export interface DbDish { id: string; name: string; price_tzs: number | null; availability: string; visible: boolean; online_ok: boolean }
export interface Problem { id: string; name?: string; reason: "not_found" | "restricted" | "unavailable" | "no_price" }
export interface PricedLine { dish_id: string; name: string; unit_price: number; qty: number; line_total: number }
export type Priced = { ok: true; lines: PricedLine[]; subtotal: number } | { ok: false; problems: Problem[] };

export function priceOrder(items: { id: string; qty: number }[], rows: DbDish[]): Priced {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const problems: Problem[] = [];
  const lines: PricedLine[] = [];
  for (const it of items) {
    const d = byId.get(it.id);
    if (!d || !d.visible) problems.push({ id: it.id, name: d?.name, reason: "not_found" });
    else if (!d.online_ok) problems.push({ id: it.id, name: d.name, reason: "restricted" });
    else if (d.availability !== "in_stock") problems.push({ id: it.id, name: d.name, reason: "unavailable" });
    else if (d.price_tzs == null) problems.push({ id: it.id, name: d.name, reason: "no_price" });
    else lines.push({ dish_id: d.id, name: d.name, unit_price: d.price_tzs, qty: it.qty, line_total: d.price_tzs * it.qty });
  }
  if (problems.length) return { ok: false, problems };
  return { ok: true, lines, subtotal: lines.reduce((s, l) => s + l.line_total, 0) };
}

export function problemText(p: Problem): string {
  const n = p.name ? `«${p.name}»` : "Одна из позиций";
  switch (p.reason) {
    case "restricted": return `${n} нельзя заказать через сайт (товар с возрастным ограничением).`;
    case "unavailable": return `${n} сейчас нет в наличии.`;
    case "no_price": return `${n} временно недоступно для заказа.`;
    default: return `${n} больше нет в меню.`;
  }
}
