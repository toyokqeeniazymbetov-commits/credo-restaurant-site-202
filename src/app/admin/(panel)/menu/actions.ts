"use server";

import { redirect } from "next/navigation";
import { audit } from "@/lib/auth/audit";
import { actionUser } from "@/lib/auth/guard";
import { query } from "@/lib/db";
import { deleteMediaIfUnused } from "@/lib/admin/media";
import { getDish } from "@/lib/admin/menu-db";
import { parseDish, type Intent } from "@/lib/admin/parse";
import { diffFields, formToRecord, isUuid, type FormState } from "@/lib/admin/util";

async function editor() {
  const u = await actionUser("content.manage");
  if (!u) redirect("/admin?denied=1");
  return u;
}

const code = (e: unknown) => (e as { code?: string }).code;
const isRedirect = (e: unknown) => typeof (e as { digest?: string }).digest === "string";

export async function saveDishAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await editor();
  const raw = formToRecord(fd);
  const id = raw.id || null;
  if (id && !isUuid(id)) redirect("/admin/menu?m=e_invalid");
  const intent = (["save", "draft", "publish"].includes(raw.intent) ? raw.intent : "save") as Intent;

  const parsed = parseDish(raw, intent);
  if (!parsed.ok) return { error: parsed.error, fields: parsed.fields, values: raw };
  const v = parsed.value;
  const p = [v.name, v.name_alt, v.category_id, v.price_tzs, v.description, v.composition, v.availability, v.stock_qty,
    v.is_popular, v.is_new, v.needs_review, v.review_note, v.sort_order, v.status];

  let createdId: string | null = null;
  try {
    if (id) {
      const before = await getDish(id);
      if (!before) redirect("/admin/menu?m=e_notfound");
      await query(
        `UPDATE dishes SET name=$2, name_alt=$3, category_id=$4, price_tzs=$5, description=$6, composition=$7, availability=$8, stock_qty=$9,
           is_popular=$10, is_new=$11, needs_review=$12, review_note=$13, sort_order=$14, status=$15 WHERE id=$1`, [id, ...p]);
      const changes = diffFields(before as unknown as Record<string, unknown>, v as unknown as Record<string, unknown>,
        ["name", "name_alt", "category_id", "price_tzs", "description", "composition", "availability", "stock_qty", "is_popular", "is_new", "needs_review", "sort_order", "status"]);
      await audit(user.id, "dish.update", "dish", id, { name: before.name, changes });
    } else {
      const rows = await query<{ id: string }>(
        `INSERT INTO dishes (name, name_alt, category_id, price_tzs, description, composition, availability, stock_qty,
           is_popular, is_new, needs_review, review_note, sort_order, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`, p);
      createdId = rows[0].id;
      await audit(user.id, "dish.create", "dish", rows[0].id, { name: v.name, price_tzs: v.price_tzs, status: v.status });
    }
  } catch (e) {
    if (isRedirect(e)) throw e;
    if (code(e) === "23505") return { error: "В этой категории уже есть блюдо с таким названием.", fields: { name: "Такое название уже есть в категории." }, values: raw };
    if (code(e) === "23503") return { error: "Выбранная категория не найдена. Обновите страницу.", fields: { category_id: "Категория не найдена." }, values: raw };
    console.error("[dish.save]", e instanceof Error ? e.message : e);
    return { error: "Не удалось сохранить. Попробуйте позже.", values: raw };
  }
  // Новое блюдо: сразу открываем его страницу, чтобы добавить фотографии
  if (createdId) redirect(`/admin/menu/${createdId}?m=created#photos`);
  redirect("/admin/menu?m=saved");
}

export async function deleteDishAction(fd: FormData): Promise<void> {
  const user = await editor();
  const id = fd.get("id");
  if (!isUuid(id)) redirect("/admin/menu?m=e_invalid");
  // Заказы хранят собственные копии названия и цены (order_items), поэтому история заказов не меняется.
  const media = await query<{ media_id: string }>("SELECT media_id FROM dish_images WHERE dish_id = $1", [id]);
  const rows = await query<{ name: string; price_tzs: number | null }>("DELETE FROM dishes WHERE id = $1 RETURNING name, price_tzs", [id]);
  if (!rows.length) redirect("/admin/menu?m=e_notfound");
  await deleteMediaIfUnused(media.map((m) => m.media_id)); // файлы фото удаляются вместе с блюдом
  await audit(user.id, "dish.delete", "dish", id, rows[0]);
  redirect("/admin/menu?m=deleted");
}

const BULK: Record<string, string> = {
  available: "availability = 'in_stock'", unavailable: "availability = 'out_of_stock'",
  publish: "status = 'published'", hide: "status = 'hidden'", draft: "status = 'draft'",
  popular_on: "is_popular = true", popular_off: "is_popular = false", new_on: "is_new = true", new_off: "is_new = false",
};

export async function bulkDishAction(fd: FormData): Promise<void> {
  const user = await editor();
  const ids = fd.getAll("ids").filter(isUuid).slice(0, 200);
  const op = String(fd.get("op") ?? "");
  const back = String(fd.get("back") ?? "").replace(/[^A-Za-z0-9_=&%.\-]/g, "");
  const to = (q: string): never => redirect(`/admin/menu?${back ? back + "&" : ""}${q}`);
  if (!ids.length) return to("m=e_nothing");

  let changed = 0;
  try {
    if (op === "move") {
      const target = fd.get("target");
      if (!isUuid(target)) return to("m=e_move_target");
      changed = (await query("UPDATE dishes SET category_id = $2 WHERE id = ANY($1::uuid[]) AND category_id IS DISTINCT FROM $2 RETURNING id", [ids, target])).length;
    } else if (op in BULK) {
      // Публикуются только проверенные блюда с ценой и категорией; остальные пропускаются, а не меняются молча.
      const guard = op === "publish" ? " AND price_tzs IS NOT NULL AND category_id IS NOT NULL AND NOT needs_review AND status <> 'published'" : "";
      changed = (await query(`UPDATE dishes SET ${BULK[op]} WHERE id = ANY($1::uuid[])${guard} RETURNING id`, [ids])).length;
    } else return to("m=e_invalid");
  } catch (e) {
    if (isRedirect(e)) throw e;
    if (code(e) === "23505") return to("m=e_conflict");
    console.error("[dish.bulk]", e instanceof Error ? e.message : e);
    return to("m=e_error");
  }
  await audit(user.id, `dish.bulk.${op}`, "dish", undefined, { requested: ids.length, changed });
  return to(`m=bulk&n=${changed}&s=${ids.length - changed}`);
}
