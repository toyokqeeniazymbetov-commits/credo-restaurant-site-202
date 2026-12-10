"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/admin/Field";
import type { FormState } from "@/lib/admin/util";
import { saveDishAction } from "./actions";

interface Props { id?: string; initial: Record<string, string>; categories: { id: string; label: string }[] }

export function DishForm({ id, initial, categories }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveDishAction, {});
  const v = (k: string) => state.values?.[k] ?? initial[k] ?? "";
  const on = (k: string) => (state.values ? state.values[k] === "on" : initial[k] === "on");
  const e = (k: string) => state.fields?.[k];

  return (
    <form action={action} className="space-y-6">
      {id && <input type="hidden" name="id" value={id} />}
      {state.error && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{state.error}</p>}

      <section className="adm-card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <Field label="Название *" error={e("name")} className="sm:col-span-2"><input name="name" required maxLength={150} defaultValue={v("name")} className="adm-input" /></Field>
        <Field label="Название на другом языке (необязательно)" error={e("name_alt")} className="sm:col-span-2"><input name="name_alt" maxLength={150} defaultValue={v("name_alt")} className="adm-input" /></Field>
        <Field label="Категория" error={e("category_id")} hint="Без категории блюдо нельзя опубликовать.">
          <select name="category_id" defaultValue={v("category_id")} className="adm-input">
            <option value="">— не выбрана —</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Цена, ₸" error={e("price")} hint="Целое число в тенге. Без цены блюдо можно сохранить только как черновик.">
          <input name="price" inputMode="numeric" defaultValue={v("price")} placeholder="например 1220" className="adm-input" />
        </Field>
        <Field label="Описание" error={e("description")} className="sm:col-span-2"><textarea name="description" maxLength={2000} defaultValue={v("description")} className="adm-input" /></Field>
        <Field label="Состав" error={e("composition")} hint="Каждая позиция состава с новой строки." className="sm:col-span-2"><textarea name="composition" maxLength={2000} defaultValue={v("composition")} className="adm-input" /></Field>
      </section>

      <section className="adm-card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <Field label="Наличие"><select name="availability" defaultValue={v("availability") || "in_stock"} className="adm-input"><option value="in_stock">В наличии</option><option value="out_of_stock">Нет в наличии</option></select></Field>
        <Field label="Остаток (необязательно)" error={e("stock_qty")}><input name="stock_qty" inputMode="numeric" defaultValue={v("stock_qty")} className="adm-input" /></Field>
        <Field label="Порядок в категории" error={e("sort_order")} hint="Меньше число — выше в списке."><input name="sort_order" inputMode="numeric" defaultValue={v("sort_order") || "0"} className="adm-input" /></Field>
        <Field label="Статус публикации" hint="Посетители видят только «Опубликовано».">
          <select name="status" defaultValue={v("status") || "draft"} className="adm-input"><option value="draft">Черновик</option><option value="published">Опубликовано</option><option value="hidden">Скрыто</option></select>
        </Field>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="is_popular" defaultChecked={on("is_popular")} className="adm-check" />Популярное</label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="is_new" defaultChecked={on("is_new")} className="adm-check" />Новинка</label>
      </section>

      <section className="adm-card space-y-3 p-4 sm:p-5">
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="needs_review" defaultChecked={on("needs_review")} className="adm-check" />Требует проверки цены и состава</label>
        {e("needs_review") && <p role="alert" className="adm-err">{e("needs_review")}</p>}
        <Field label="Заметка о проверке (видна только в админ-панели)" error={e("review_note")}><input name="review_note" maxLength={500} defaultValue={v("review_note")} className="adm-input" /></Field>
      </section>

      <p className="text-sm text-milk/55">Фотографии добавляются на странице блюда после первого сохранения (раздел «Фотографии»).</p>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-milk/10 bg-ink/95 px-4 py-3 backdrop-blur lg:mx-0 lg:rounded-xl lg:border">
        <button type="submit" name="intent" value="save" disabled={pending} className="btn btn-gold btn-sm disabled:opacity-60">{pending ? "Сохраняем…" : "Сохранить"}</button>
        <button type="submit" name="intent" value="draft" disabled={pending} className="btn btn-ghost btn-sm disabled:opacity-60">Сохранить как черновик</button>
        <button type="submit" name="intent" value="publish" disabled={pending} className="btn btn-ghost btn-sm disabled:opacity-60">Опубликовать</button>
        <Link href="/admin/menu" className="btn btn-ghost btn-sm">Отменить</Link>
      </div>
    </form>
  );
}
