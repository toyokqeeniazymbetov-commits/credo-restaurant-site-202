"use server";

import { redirect } from "next/navigation";
import { audit } from "@/lib/auth/audit";
import { actionUser } from "@/lib/auth/guard";
import { query, withTransaction } from "@/lib/db";
import { deleteMediaIfUnused } from "@/lib/admin/media";
import { getCategory } from "@/lib/admin/menu-db";
import { parseCategory, type Intent } from "@/lib/admin/parse";
import { formToRecord, isUuid, reorderIds, type FormState } from "@/lib/admin/util";
import { isRestrictedName } from "@/lib/restricted";
import { slugify, uniqueSlug } from "@/lib/slug";

async function editor() {
  const u = await actionUser("content.manage");
  if (!u) redirect("/admin?denied=1");
  return u;
}
const code = (e: unknown) => (e as { code?: string }).code;
const isRedirect = (e: unknown) => typeof (e as { digest?: string }).digest === "string";

export async function saveCategoryAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await editor();
  const raw = formToRecord(fd);
  const id = raw.id || null;
  if (id && !isUuid(id)) redirect("/admin/categories?m=e_invalid");
  const intent = (["save", "draft", "publish"].includes(raw.intent) ? raw.intent : "save") as Intent;
  const parsed = parseCategory(raw, intent);
  if (!parsed.ok) return { error: parsed.error, fields: parsed.fields, values: raw };
  const v = parsed.value;

  let createdId: string | null = null;
  try {
    // Подкатегории: только один уровень вложенности
    let parentName: string | null = null;
    let parentAllows = true;
    let parentRestricted = false;
    if (v.parent_id) {
      const parent = await getCategory(v.parent_id);
      if (!parent || parent.parent_id || parent.id === id)
        return { error: "Родительской может быть только обычная категория верхнего уровня.", fields: { parent_id: "Выберите категорию верхнего уровня." }, values: raw };
      parentName = parent.name; parentAllows = parent.allow_online_order; parentRestricted = parent.is_age_restricted;
    }
    if (id && v.parent_id) {
      const self = await getCategory(id);
      if (self && self.children_count > 0)
        return { error: "У этой категории есть подкатегории, поэтому она не может сама стать подкатегорией.", fields: { parent_id: "Сначала перенесите её подкатегории." }, values: raw };
    }
    // Возрастное ограничение (алкоголь): признак включается по галочке, по названию или от родителя, и НИКОГДА не снимается.
    // Дополнительно его удерживают триггеры базы данных (миграция 004).
    const existing = id ? await getCategory(id) : null;
    const restricted = Boolean(existing?.is_age_restricted) || v.age_restricted || isRestrictedName(v.name) || isRestrictedName(parentName) || parentRestricted;
    const allow = v.allow_online_order && !restricted && parentAllows;

    if (id) {
      const before = await getCategory(id);
      if (!before) redirect("/admin/categories?m=e_notfound");
      await query(
        `UPDATE categories SET name=$2, name_alt=$3, description=$4, icon=$5, parent_id=$6, status=$7, allow_online_order=$8,
           is_age_restricted = (is_age_restricted OR $10), sort_order = COALESCE($9, sort_order) WHERE id=$1`,
        [id, v.name, v.name_alt, v.description, v.icon, v.parent_id, v.status, allow, v.sort_order, restricted]);
      await audit(user.id, "category.update", "category", id, { name: before.name, status: [before.status, v.status] });
    } else {
      const slugs = (await query<{ slug: string }>("SELECT slug FROM categories WHERE slug LIKE $1", [`${slugify(v.name)}%`])).map((r) => r.slug);
      const slug = uniqueSlug(slugify(v.name), slugs);
      const order = v.sort_order ?? (await query<{ n: number }>(
        "SELECT COALESCE(max(sort_order), 0)::int + 10 AS n FROM categories WHERE parent_id IS NOT DISTINCT FROM $1::uuid", [v.parent_id]))[0].n;
      const rows = await query<{ id: string }>(
        `INSERT INTO categories (slug, name, name_alt, description, icon, parent_id, status, allow_online_order, sort_order, is_age_restricted)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [slug, v.name, v.name_alt, v.description, v.icon, v.parent_id, v.status, allow, order, restricted]);
      createdId = rows[0].id;
      await audit(user.id, "category.create", "category", rows[0].id, { name: v.name, parent: v.parent_id });
    }
  } catch (e) {
    if (isRedirect(e)) throw e;
    if (code(e) === "23505") return { error: "Категория с таким названием уже есть на этом уровне.", fields: { name: "Такое название уже есть." }, values: raw };
    console.error("[category.save]", e instanceof Error ? e.message : e);
    return { error: "Не удалось сохранить. Попробуйте позже.", values: raw };
  }
  if (createdId) redirect(`/admin/categories/${createdId}?m=created#photos`); // сразу можно добавить обложку
  redirect("/admin/categories?m=saved");
}

export async function setCategoryStatusAction(fd: FormData): Promise<void> {
  const user = await editor();
  const id = fd.get("id"); const status = fd.get("status");
  if (!isUuid(id) || (status !== "published" && status !== "hidden" && status !== "draft")) redirect("/admin/categories?m=e_invalid");
  const rows = await query<{ id: string }>("UPDATE categories SET status = $2 WHERE id = $1 RETURNING id", [id, status]);
  if (!rows.length) redirect("/admin/categories?m=e_notfound");
  await audit(user.id, "category.status", "category", id, { status });
  redirect(`/admin/categories?m=${status === "published" ? "published" : "hidden"}`);
}

/** Сдвиг вверх/вниз среди «соседей» (того же уровня). Порядок пересчитывается в транзакции. */
export async function moveCategoryAction(fd: FormData): Promise<void> {
  const user = await editor();
  const id = fd.get("id"); const dir = fd.get("dir");
  if (!isUuid(id) || (dir !== "up" && dir !== "down")) redirect("/admin/categories?m=e_invalid");
  await withTransaction(async (c) => {
    const self = await c.query<{ parent_id: string | null }>("SELECT parent_id FROM categories WHERE id = $1", [id]);
    if (!self.rows.length) return;
    const sib = await c.query<{ id: string }>(
      "SELECT id FROM categories WHERE parent_id IS NOT DISTINCT FROM $1::uuid ORDER BY sort_order, name FOR UPDATE", [self.rows[0].parent_id]);
    const order = reorderIds(sib.rows.map((r) => r.id), id, dir);
    for (let i = 0; i < order.length; i++) await c.query("UPDATE categories SET sort_order = $2 WHERE id = $1", [order[i], (i + 1) * 10]);
  });
  await audit(user.id, "category.reorder", "category", id, { dir });
  redirect("/admin/categories?m=reordered");
}

/**
 * Удаление: если в категории есть блюда, их нужно сначала переместить (move_to обязателен).
 * Подкатегории поднимаются на уровень выше. Всё выполняется в одной транзакции.
 */
export async function deleteCategoryAction(fd: FormData): Promise<void> {
  const user = await editor();
  const id = fd.get("id"); const moveTo = String(fd.get("move_to") ?? "");
  if (!isUuid(id)) redirect("/admin/categories?m=e_invalid");
  let outcome: { status: string; name?: string; moved?: number; cover?: string | null } = { status: "e_error" };
  try {
    outcome = await withTransaction(async (c) => {
      const cat = await c.query<{ parent_id: string | null; name: string; cover_media_id: string | null }>("SELECT parent_id, name, cover_media_id FROM categories WHERE id = $1 FOR UPDATE", [id]);
      if (!cat.rows.length) return { status: "e_notfound" };
      const n = (await c.query<{ n: number }>("SELECT count(*)::int AS n FROM dishes WHERE category_id = $1", [id])).rows[0].n;
      if (n > 0) {
        if (!isUuid(moveTo) || moveTo === id) return { status: "e_move_target" };
        const target = await c.query("SELECT 1 FROM categories WHERE id = $1", [moveTo]);
        if (!target.rows.length) return { status: "e_move_target" };
        await c.query("UPDATE dishes SET category_id = $2 WHERE category_id = $1", [id, moveTo]);
      }
      await c.query("UPDATE categories SET parent_id = $2 WHERE parent_id = $1", [id, cat.rows[0].parent_id]);
      await c.query("DELETE FROM categories WHERE id = $1", [id]);
      return { status: "ok", name: cat.rows[0].name, moved: n, cover: cat.rows[0].cover_media_id };
    });
  } catch (e) {
    if (code(e) === "23505") redirect("/admin/categories?m=e_conflict");
    console.error("[category.delete]", e instanceof Error ? e.message : e);
    redirect("/admin/categories?m=e_error");
  }
  if (outcome.status !== "ok") redirect(`/admin/categories?m=${outcome.status}`);
  await deleteMediaIfUnused([outcome.cover]); // обложка удаляется вместе с категорией
  await audit(user.id, "category.delete", "category", id, { name: outcome.name, dishes_moved: outcome.moved, moved_to: outcome.moved ? moveTo : null });
  redirect(`/admin/categories?m=${outcome.moved ? "deleted_moved" : "deleted"}`);
}
