// Автономная проверка (без БД): данные seed против ТЗ + статическая проверка SQL-миграции.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const menu = JSON.parse(read("db/seed/menu.json"));
const pk = JSON.parse(read("db/seed/packages.json"));
let errors = 0;
const fail = (m) => { errors++; console.error("✗", m); };
const ok = (m) => console.log("✓", m);

// Эталон из ТЗ: категория | блюдо | цена (null = не задана) | draft?
const T = `
Хлеб и выпечка|Нан себеті|500
Хлеб и выпечка|Нан себеті (бауырсақ, қара нан, лепешка)|1220
Хлеб и выпечка|Самса|500
Хлеб и выпечка|Пирожки|250
Хлеб и выпечка|Беляши|300
Хлеб и выпечка|Чебуреки|300
Кәуаптар|Тауық еті|2190
Кәуаптар|Үйрек еті|2390
Кәуаптар|Қой еті кәуабы|2500
Комбо №1 (кәуап)|Комбо №1 (кәуап)|14000
Комбо №2 (кәуап)|Комбо №2 (кәуап)|18000|draft
Горячие блюда на компанию (5–10 человек)|Бешбармак|25000
Горячие блюда на компанию (5–10 человек)|Комбо №1|14000
Горячие блюда на компанию (5–10 человек)|Комбо №2|16000
Горячие блюда на компанию (5–10 человек)|Комбо №3|9000
Горячие блюда на компанию (5–10 человек)|Комбо №4|25000
Салаты|Цезарь с курицей|2190
Салаты|Хрустящий баклажан|2190
Салаты|Грек салаты|1790
Салаты|Кредо пай|1990
Салаты|Нежный салат|1590
Салаты|Ачи-чук|1090
Салаты|Бавари (оливье)|1090
Салаты|Русская закуска|1190
Салаты|Мексика|2390
Пицца|Маргарита|2290
Пицца|Пепперони|2290
Пицца|Сырная|2290
Пицца|Четыре сезона|2890
Фастфуд|Донер|1200
Фастфуд|Чикен 10 шт.|2990
Фастфуд|Чикен 18 шт.|4600
Фастфуд|Чикен 32 шт.|8290
Фастфуд|Фри|800
Фастфуд|Наггетсы|1000
Соусы|Кетчуп||draft
Соусы|Қызыл соус||draft
Соусы|Ақ соус||draft
Горячие напитки|Қара шай|180
Горячие напитки|Сүтпен шай|200
Горячие напитки|Лимон қосылған шай|200
Горячие напитки|Кофе|200
Горячие напитки|Қазақша шай 1 л|1350
Горячие напитки|Қазақша шай 0,5 л|750
Горячие напитки|Қара шай 1 л|1110
Горячие напитки|Қара шай 0,5 л|500
Горячие напитки|Ташкент шай|1590
Горячие напитки|Жеміс-жидек шайы|1190
Десерты|Торт|1000
Десерты|Шоколад|1000
Прохладительные напитки|Табиғи шырын|1000
Прохладительные напитки|Кола 1 л|1000
Прохладительные напитки|Фанта|1000
Прохладительные напитки|Спрайт 1 л|1000
Прохладительные напитки|Макси чай|1000
Прохладительные напитки|Газдалмаған су|500
Прохладительные напитки|Газдалған су|550
Прохладительные напитки|Құйма лимонад|400
Прохладительные напитки|Құйма квас|400
Прохладительные напитки|Құйма мохито|400
Прохладительные напитки|Анар шырыны|400|draft
Снеки|Чипсы|890
Снеки|Чипсы үлкен|1200
Снеки|Курт|250
Снеки|Кириешки кішкентай|300
Снеки|Кириешки үлкен|500
Снеки|Фисташки|1100
Снеки|Чечил|630
Снеки|Өрілген чечил|1000
Снеки|Үлкен чечил|1000
Снеки|Шемішкі|600
Снеки|Үлкен шемішкі|700
Снеки|Гренки|600
Снеки|Арахис|500`.trim().split("\n").map((l) => { const [c, n, p, d] = l.split("|"); return { c, n, p: p ? +p : null, draft: d === "draft" }; });

const actual = [];
for (const c of menu.categories) for (const d of c.dishes) actual.push({ c: c.name, n: d.name, p: d.price, draft: d.status === "draft" });
const key = (x) => `${x.c}|${x.n}`;
const amap = new Map(actual.map((x) => [key(x), x]));
if (amap.size !== actual.length) fail("В seed есть дубликаты (категория+название)");
for (const t of T) {
  const a = amap.get(key(t));
  if (!a) { fail(`Нет блюда: ${key(t)}`); continue; }
  if (a.p !== t.p) fail(`Цена не совпадает: ${key(t)} ${a.p} ≠ ${t.p}`);
  if (a.draft !== t.draft) fail(`Статус не совпадает: ${key(t)}`);
}
for (const a of actual) if (!T.some((t) => key(t) === key(a))) fail(`Лишнее блюдо в seed: ${key(a)}`);
if (!errors) ok(`Меню: ${T.length} позиций из ТЗ совпадают по категории, названию, цене и статусу`);
const catNames = menu.categories.map((c) => c.name);
ok(`Категорий: ${catNames.length}`);
for (const c of menu.categories) for (const d of c.dishes) {
  if (d.status === "published" && d.price == null) fail(`Опубликовано без цены: ${d.name}`);
  if (d.status === "draft" && !d.needs_review) fail(`Черновик без пометки проверки: ${d.name}`);
}
const fish = menu.uncategorized_dishes.find((d) => d.name === "Рыбный сет");
if (fish && fish.status === "draft" && fish.price == null && !fish.composition) ok("«Рыбный сет»: черновик, без цены и состава");
else fail("«Рыбный сет» заведён неверно");
const comp = (c, n) => menu.categories.find((x) => x.name === c).dishes.find((d) => d.name === n).composition;
const expComp = [
  ["Комбо №1 (кәуап)", "Комбо №1 (кәуап)", "Тауық еті — 2 шт.|Үйрек еті — 3 шт.|Чиккен — 10 шт.|Салат|Лаваш"],
  ["Комбо №2 (кәуап)", "Комбо №2 (кәуап)", "Тауық еті — 3 шт.|Үйрек еті — 3 шт.|Балық — 5 шт.|Сиыр етінен люля — 5 шт.|Тауық етінен люля — 5 шт.|Салат|Лаваш"],
  ["Горячие блюда на компанию (5–10 человек)", "Комбо №1", "Манты — 12 шт.|Бурыш — 12 шт.|Тефтели — 12 шт.|Деревенский картофель"],
  ["Горячие блюда на компанию (5–10 человек)", "Комбо №2", "Манты — 12 шт.|Сиыр еті|Тауық еті|Күріш"],
  ["Горячие блюда на компанию (5–10 человек)", "Комбо №3", "Сиыр еті|Күріш|Деревенский картофель"],
  ["Горячие блюда на компанию (5–10 человек)", "Комбо №4", "Қуырдақ және манты"],
];
let compOk = true;
for (const [c, n, e] of expComp) if (comp(c, n) !== e.split("|").join("\n")) { compOk = false; fail(`Состав не совпадает: ${c} / ${n}`); }
if (compOk) ok("Составы всех 6 комбо совпадают с ТЗ; комбо в разных категориях — отдельные позиции");

// Банкеты и садақа
const P = Object.fromEntries(pk.packages.map((p) => [p.seed_key, p]));
const expP = { "banquet-8500": [8500, 96], "banquet-10000": [10000, 96], "banquet-11000": [11000, 96], "sadaqa-5000": [5000, 180], "sadaqa-5500": [5500, 180] };
for (const [k, [price, max]] of Object.entries(expP)) {
  if (!P[k]) fail(`Нет предложения ${k}`);
  else if (P[k].price_per_person_tzs !== price || P[k].max_guests !== max) fail(`Цена/лимит неверны: ${k}`);
}
const items = (k, s) => P[k].sections.find((x) => x.key === s)?.items.length;
const cnt = [["banquet-8500", "cold", 4], ["banquet-8500", "salads", 7], ["banquet-10000", "salads", 7], ["banquet-11000", "cold", 6], ["banquet-11000", "salads", 6], ["banquet-11000", "gifts", 3], ["sadaqa-5000", "salads", 5], ["sadaqa-5500", "extras", 8], ["sadaqa-5500", "gifts", 2]];
for (const [k, s, n] of cnt) if (items(k, s) !== n) fail(`Число пунктов ${k}/${s}: ${items(k, s)} ≠ ${n}`);
if (Object.keys(P).length === 5) ok("Банкеты (3) и садақа (2): цены, лимиты 96/180 и ключевые составы совпадают");

// Статическая проверка SQL
const sql = readdirSync(path.join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort().map((f) => read(`migrations/${f}`)).join("\n");
const noComments = sql.replace(/--.*$/gm, "").replace(/'[^']*'/g, "''");
let depth = 0, bal = true;
for (const ch of noComments) { if (ch === "(") depth++; if (ch === ")") depth--; if (depth < 0) bal = false; }
if (depth !== 0 || !bal) fail("SQL: несбалансированные скобки");
const dollar = (noComments.match(/\$\$/g) || []).length;
if (dollar % 2) fail("SQL: нечётное число $$");
const created = new Set(); let order = true;
for (const m of noComments.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)) {
  for (const r of m[2].matchAll(/REFERENCES (\w+)\(/g)) if (r[1] !== m[1] && !created.has(r[1])) { order = false; fail(`SQL: ${m[1]} ссылается на ${r[1]} до его создания`); }
  created.add(m[1]);
}
const stmts = noComments.split(/;\s*(?:\n|$)/).filter((s) => s.trim()).length;
if (!errors) ok(`SQL: скобки/$$ сбалансированы, ${created.size} таблиц, порядок FK верен, ~${stmts} операторов (выполнение в Postgres НЕ проверено)`);
console.log(errors ? `\nОШИБОК: ${errors}` : "\nВсе автономные проверки пройдены");
process.exit(errors ? 1 : 0);
