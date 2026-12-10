"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/admin/Field";
import type { FormState } from "@/lib/admin/util";
import { saveCategoryAction } from "./actions";

interface Props {
  id?: string; initial: Record<string, string>; parents: { id: string; label: string }[];
  hasChildren?: boolean; restricted?: boolean;
}

export function CategoryForm({ id, initial, parents, hasChildren, restricted }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCategoryAction, {});
  const v = (k: string) => state.values?.[k] ?? initial[k] ?? "";
  const on = (k: string) => (state.values ? state.values[k] === "on" : initial[k] === "on");
  const e = (k: string) => state.fields?.[k];

  return (
    <form action={action} className="space-y-6">
      {id && <input type="hidden" name="id" value={id} />}
      {state.error && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{state.error}</p>}
      <section className="adm-card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <Field label="Название *" error={e("name")} className="sm:col-span-2"><input name="name" required maxLength={100} defaultValue={v("name")} className="adm-input" /></Field>
        <Field label="Название на другом языке (необязательно)" error={e("name_alt")} className="sm:col-span-2"><input name="name_alt" maxLength={100} defaultValue={v("name_alt")} className="adm-input" /></Field>
        <Field label="Описание" error={e("description")} className="sm:col-span-2"><textarea name="description" maxLength={1000} defaultValue={v("description")} className="adm-input" /></Field>
        <Field label="Подкатегория для…" error={e("parent_id")} hint={hasChildren ? "У категории есть подкатегории, поэтому она остаётся верхнего уровня." : "Оставьте пустым, чтобы создать обычную категорию."}>
          <select name="parent_id" defaultValue={v("parent_id")} disabled={hasChildren} className="adm-input">
            <option value="">— верхний уровень —</option>
            {parents.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </Field>
        <Field label="Порядок" error={e("sort_order")} hint="Меньше число — выше. Пусто — в конец списка."><input name="sort_order" inputMode="numeric" defaultValue={v("sort_order")} className="adm-input" /></Field>
        <Field label="Иконка (необязательно)" error={e("icon")}><input name="icon" maxLength={40} defaultValue={v("icon")} className="adm-input" /></Field>
        <Field label="Статус публикации" hint="Посетители видят только «Опубликовано».">
          <select name="status" defaultValue={v("status") || "draft"} className="adm-input"><option value="draft">Черновик</option><option value="published">Опубликовано</option><option value="hidden">Скрыто</option></select>
        </Field>
        <div className="space-y-2 sm:col-span-2">
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="age_restricted" defaultChecked={Boolean(restricted) || on("age_restricted")} disabled={restricted} className="adm-check" />
            Алкогольная продукция / возрастное ограничение (18+)
          </label>
          {restricted
            ? <p className="text-sm text-gold">Признак включён и не может быть снят. Блюда этой категории (и её подкатегорий) нельзя заказать через сайт: ни в корзину, ни в заказ, ни в WhatsApp.</p>
            : <p className="text-xs text-milk/50">Включайте для категорий с алкоголем (например «Алкомаркет»). После сохранения признак снять нельзя. Категории с такими названиями получают его автоматически.</p>}
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="allow_online_order" defaultChecked={on("allow_online_order") && !restricted} disabled={restricted} className="adm-check" />
            Разрешить заказ блюд этой категории через сайт
          </label>
        </div>
      </section>
      <p className="text-sm text-milk/55">Обложка добавляется на странице категории после первого сохранения.</p>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-milk/10 bg-ink/95 px-4 py-3 backdrop-blur lg:mx-0 lg:rounded-xl lg:border">
        <button type="submit" name="intent" value="save" disabled={pending} className="btn btn-gold btn-sm disabled:opacity-60">{pending ? "Сохраняем…" : "Сохранить"}</button>
        <button type="submit" name="intent" value="draft" disabled={pending} className="btn btn-ghost btn-sm disabled:opacity-60">Сохранить как черновик</button>
        <button type="submit" name="intent" value="publish" disabled={pending} className="btn btn-ghost btn-sm disabled:opacity-60">Опубликовать</button>
        <Link href="/admin/categories" className="btn btn-ghost btn-sm">Отменить</Link>
      </div>
    </form>
  );
}
