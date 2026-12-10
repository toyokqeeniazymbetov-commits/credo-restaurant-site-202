// Автономные тесты логики меню на данных seed (без БД). Запуск: npm run test:menu (Node 22+).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSections, countDishes, normalize, compositionLines } from "../src/lib/menu-logic.ts";

const seed = JSON.parse(readFileSync(new URL("../db/seed/menu.json", import.meta.url), "utf8"));
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };

// Имитация публичного запроса: только опубликованные блюда опубликованных категорий
const categories = [], dishes = [];
for (const c of seed.categories) {
  if (c.status !== "published") continue;
  categories.push({ id: c.slug, parent_id: null, slug: c.slug, name: c.name, name_alt: null, description: null, cover_url: null, sort_order: c.sort_order });
  for (const d of c.dishes) if (d.status === "published")
    dishes.push({ id: d.seed_key, category_id: c.slug, name: d.name, name_alt: null, price_tzs: d.price, description: null,
      composition: d.composition ?? null, availability: "in_stock", is_popular: false, is_new: false, orderable: true, images: [] });
}
const all = buildSections(categories, dishes);
const names = new Set(all.flatMap((s) => s.dishes.map((d) => d.name)));

test("видимо 69 блюд: 75 в seed минус 6 черновиков", () => assert.equal(countDishes(all), 69));
test("черновики не попадают в меню", () => {
  for (const x of ["Кетчуп", "Қызыл соус", "Ақ соус", "Анар шырыны", "Рыбный сет"]) assert.ok(!names.has(x), x);
  assert.ok(!all.some((s) => s.category.slug === "combo-2-kebab"));
});
test("категории без видимых блюд (соусы, комбо №2) скрыты: остаётся 11", () => {
  assert.equal(all.length, 11);
  assert.ok(!all.some((s) => s.category.slug === "sauces"));
});
test("все цены — целые тенге", () => assert.ok(dishes.every((d) => Number.isInteger(d.price_tzs) && d.price_tzs > 0)));
test("порядок категорий сохраняется", () => assert.equal(all[0].category.slug, "bread"));
test("поиск «бешбармак» находит 1 блюдо", () => assert.equal(countDishes(buildSections(categories, dishes, "бешбармак")), 1));
test("поиск «комбо» находит 5 (комбо №1 кәуап + 4 горячих) в 2 категориях", () => {
  const s = buildSections(categories, dishes, "комбо");
  assert.equal(countDishes(s), 5); assert.equal(s.length, 2);
});
test("поиск без учёта регистра и по составу («ЛАВАШ»)", () => assert.equal(countDishes(buildSections(categories, dishes, "ЛАВАШ")), 1));
test("поиск по нескольким словам", () => assert.equal(countDishes(buildSections(categories, dishes, "чикен 18")), 1));
test("ничего не найдено → пустой результат", () => assert.equal(buildSections(categories, dishes, "zzzzzz").length, 0));
test("ё = е", () => assert.equal(normalize("Ёлка  Тест"), "елка тест"));
test("состав разбивается по строкам", () => assert.equal(compositionLines("а\n\n б \n").length, 2));
test("подкатегории: блюда родителя и ребёнка, пустые ребёнка не показываются", () => {
  const cats = [
    { id: "p", parent_id: null, slug: "p", name: "P", sort_order: 1 },
    { id: "c1", parent_id: "p", slug: "c1", name: "C1", sort_order: 2 },
    { id: "c2", parent_id: "p", slug: "c2", name: "C2", sort_order: 3 },
  ];
  const ds = [{ id: "1", category_id: "c1", name: "Борщ" }, { id: "2", category_id: "p", name: "Суп" }];
  const s = buildSections(cats, ds);
  assert.equal(s.length, 1); assert.equal(s[0].dishes.length, 1); assert.equal(s[0].children.length, 1);
  assert.equal(buildSections(cats, ds, "борщ")[0].dishes.length, 0);
});
console.log(`\nПройдено тестов: ${n}`);
