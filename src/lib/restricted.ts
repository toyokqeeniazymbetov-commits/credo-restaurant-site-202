/**
 * Категории алкогольной продукции: онлайн-заказ, корзина и доставка запрещены (законодательство РК, возрастные ограничения).
 * Администратор может вести такую категорию как информационный раздел, но включить в ней заказ через сайт нельзя.
 */
const STEMS = ["алког", "алкомаркет", "спиртн", "виск", "водк", "коньяк", "пив", "шампан", "ликер", "текил", "настойк", "alcohol", "wine", "beer", "vodka", "whisk", "liquor"];
const EXACT = new Set(["вино", "вина", "вине", "вином", "вин", "ром", "джин"]);

export function isRestrictedName(name: string | null | undefined): boolean {
  if (!name) return false;
  return name.toLowerCase().split(/[^a-zа-яёәғқңөұүһі0-9]+/).filter(Boolean)
    .some((t) => EXACT.has(t) || STEMS.some((s) => t.startsWith(s)));
}
