import { isUuid } from "./util";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string; fields: Record<string, string> };
type Raw = Record<string, string | undefined>;
const fail = (error: string, fields: Record<string, string>): Parsed<never> => ({ ok: false, error, fields });
const str = (v: string | undefined) => (v ?? "").trim();
const orNull = (v: string) => (v ? v : null);
const checked = (v: string | undefined) => v === "on" || v === "true";

/** Цена в целых тенге: допускает пробелы и знак ₸. Пусто → null (допустимо только для черновика). */
export function parsePrice(raw: string | undefined): number | null | "invalid" {
  const s = (raw ?? "").replace(/[\s\u00a0₸]/g, "");
  if (!s) return null;
  if (!/^\d{1,8}$/.test(s)) return "invalid";
  return Number(s);
}

function parseIntIn(raw: string | undefined, min: number, max: number): number | null | "invalid" {
  const s = str(raw);
  if (!s) return null;
  if (!/^-?\d{1,9}$/.test(s)) return "invalid";
  const n = Number(s);
  return n < min || n > max ? "invalid" : n;
}

export const STATUSES = ["draft", "published", "hidden"] as const;
export type Status = (typeof STATUSES)[number];
export type Intent = "save" | "draft" | "publish";

export interface DishInput {
  name: string; name_alt: string | null; category_id: string | null; price_tzs: number | null;
  description: string | null; composition: string | null; availability: "in_stock" | "out_of_stock";
  stock_qty: number | null; is_popular: boolean; is_new: boolean; needs_review: boolean; review_note: string | null;
  sort_order: number; status: Status;
}

export function parseDish(raw: Raw, intent: Intent): Parsed<DishInput> {
  const f: Record<string, string> = {};
  const name = str(raw.name);
  if (!name) f.name = "Укажите название блюда.";
  else if (name.length > 150) f.name = "Название не длиннее 150 символов.";
  const name_alt = str(raw.name_alt);
  if (name_alt.length > 150) f.name_alt = "Не длиннее 150 символов.";

  const catRaw = str(raw.category_id);
  if (catRaw && !isUuid(catRaw)) f.category_id = "Некорректная категория.";

  const price = parsePrice(raw.price);
  if (price === "invalid") f.price = "Цена — целое число в тенге, например 1220.";

  const description = str(raw.description);
  if (description.length > 2000) f.description = "Описание не длиннее 2000 символов.";
  const composition = (raw.composition ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join("\n");
  if (composition.length > 2000) f.composition = "Состав не длиннее 2000 символов.";

  const availability = raw.availability === "out_of_stock" ? "out_of_stock" : "in_stock";
  const stock = parseIntIn(raw.stock_qty, 0, 100000);
  if (stock === "invalid") f.stock_qty = "Количество — целое число от 0 до 100000.";
  const sort = parseIntIn(raw.sort_order, -100000, 100000);
  if (sort === "invalid") f.sort_order = "Порядок — целое число.";
  const review_note = str(raw.review_note);
  if (review_note.length > 500) f.review_note = "Не длиннее 500 символов.";

  const status: Status = intent === "draft" ? "draft" : intent === "publish" ? "published"
    : (STATUSES as readonly string[]).includes(raw.status ?? "") ? (raw.status as Status) : "draft";
  const needs_review = checked(raw.needs_review);

  if (status === "published") {
    if (!catRaw) f.category_id = "Чтобы опубликовать блюдо, выберите категорию.";
    if (price === null) f.price = "Чтобы опубликовать блюдо, укажите цену.";
    if (needs_review) f.needs_review = "Снимите отметку «Требует проверки» — этим вы подтверждаете, что цена и состав проверены.";
  }
  if (Object.keys(f).length) return fail("Проверьте выделенные поля.", f);

  return { ok: true, value: {
    name, name_alt: orNull(name_alt), category_id: orNull(catRaw), price_tzs: price as number | null,
    description: orNull(description), composition: orNull(composition), availability,
    stock_qty: stock as number | null, is_popular: checked(raw.is_popular), is_new: checked(raw.is_new),
    needs_review, review_note: needs_review ? orNull(review_note) : null, sort_order: (sort as number | null) ?? 0, status,
  } };
}

export interface CategoryInput {
  name: string; name_alt: string | null; description: string | null; icon: string | null; parent_id: string | null;
  sort_order: number | null; status: Status; allow_online_order: boolean; age_restricted: boolean;
}

export function parseCategory(raw: Raw, intent: Intent): Parsed<CategoryInput> {
  const f: Record<string, string> = {};
  const name = str(raw.name);
  if (!name) f.name = "Укажите название категории.";
  else if (name.length > 100) f.name = "Название не длиннее 100 символов.";
  const name_alt = str(raw.name_alt);
  if (name_alt.length > 100) f.name_alt = "Не длиннее 100 символов.";
  const description = str(raw.description);
  if (description.length > 1000) f.description = "Описание не длиннее 1000 символов.";
  const icon = str(raw.icon);
  if (icon.length > 40) f.icon = "Не длиннее 40 символов.";
  const parent = str(raw.parent_id);
  if (parent && !isUuid(parent)) f.parent_id = "Некорректная родительская категория.";
  const sort = parseIntIn(raw.sort_order, -100000, 100000);
  if (sort === "invalid") f.sort_order = "Порядок — целое число.";
  const status: Status = intent === "draft" ? "draft" : intent === "publish" ? "published"
    : (STATUSES as readonly string[]).includes(raw.status ?? "") ? (raw.status as Status) : "draft";
  if (Object.keys(f).length) return fail("Проверьте выделенные поля.", f);
  return { ok: true, value: {
    name, name_alt: orNull(name_alt), description: orNull(description), icon: orNull(icon), parent_id: orNull(parent),
    sort_order: sort as number | null, status, allow_online_order: checked(raw.allow_online_order), age_restricted: checked(raw.age_restricted),
  } };
}
