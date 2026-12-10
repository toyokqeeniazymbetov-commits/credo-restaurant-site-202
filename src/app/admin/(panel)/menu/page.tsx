import Link from "next/link";
import { Flash } from "@/components/admin/Flash";
import { SelectAll } from "@/components/admin/SelectAll";
import { requirePermission } from "@/lib/auth/guard";
import { categoryOptions, listDishes, PAGE_SIZE } from "@/lib/admin/menu-db";
import { formatTzs } from "@/lib/format";
import { bulkDishAction } from "./actions";

export const dynamic = "force-dynamic";

type SP = Record<string, string | undefined>;
const STATUS_LABEL = { published: "Опубликовано", draft: "Черновик", hidden: "Скрыто" } as const;

export default async function MenuAdminPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("content.manage");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [categories, { rows, total }] = await Promise.all([
    categoryOptions(),
    listDishes({ q: sp.q, category: sp.category, status: sp.status, availability: sp.availability, flag: sp.flag, sort: sp.sort, dir: sp.dir, page }),
  ]);

  const keep = new URLSearchParams();
  for (const k of ["q", "category", "status", "availability", "flag", "sort", "dir"]) if (sp[k]) keep.set(k, sp[k]!);
  const filtered = keep.size > 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => `/admin/menu?${new URLSearchParams({ ...Object.fromEntries(keep), page: String(p) })}`;

  return (
    <div className="max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="h2">Меню и блюда</h1>
        <Link href="/admin/menu/new" className="btn btn-gold">Добавить блюдо</Link>
      </div>
      <Flash m={sp.m} n={sp.n} s={sp.s} />

      <details className="adm-card mb-4 p-4" open={filtered}>
        <summary className="cursor-pointer font-semibold">Поиск и фильтры{filtered && <span className="ml-2 text-gold">· включены</span>}</summary>
        <form method="get" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input name="q" defaultValue={sp.q} placeholder="Поиск по названию, составу" aria-label="Поиск" className="adm-input sm:col-span-2" />
          <select name="category" defaultValue={sp.category ?? ""} aria-label="Категория" className="adm-input"><option value="">Все категории</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          <select name="status" defaultValue={sp.status ?? ""} aria-label="Статус" className="adm-input"><option value="">Любой статус</option><option value="published">Опубликовано</option><option value="draft">Черновики</option><option value="hidden">Скрыто</option></select>
          <select name="availability" defaultValue={sp.availability ?? ""} aria-label="Наличие" className="adm-input"><option value="">Любое наличие</option><option value="in_stock">В наличии</option><option value="out_of_stock">Нет в наличии</option></select>
          <select name="flag" defaultValue={sp.flag ?? ""} aria-label="Отметки" className="adm-input"><option value="">Все блюда</option><option value="popular">Популярные</option><option value="new">Новинки</option><option value="review">Требуют проверки</option><option value="noprice">Без цены</option><option value="nocat">Без категории</option><option value="nophoto">Без фото</option></select>
          <select name="sort" defaultValue={sp.sort ?? "order"} aria-label="Сортировка" className="adm-input"><option value="order">Как в меню</option><option value="name">По названию</option><option value="price">По цене</option><option value="date">По дате добавления</option></select>
          <select name="dir" defaultValue={sp.dir ?? "asc"} aria-label="Направление" className="adm-input"><option value="asc">По возрастанию</option><option value="desc">По убыванию</option></select>
          <div className="flex gap-2"><button type="submit" className="btn btn-gold btn-sm">Применить</button><Link href="/admin/menu" className="btn btn-ghost btn-sm">Сбросить</Link></div>
        </form>
      </details>

      <p className="mb-3 text-sm text-milk/60">Найдено блюд: {total}</p>

      <form action={bulkDishAction}>
        <input type="hidden" name="back" value={keep.toString()} />
        <div className="adm-card mb-3 flex flex-wrap items-center gap-3 p-3">
          <SelectAll name="ids" />
          <select name="op" defaultValue="" aria-label="Действие" className="adm-input !w-auto" required>
            <option value="" disabled>Действие с отмеченными…</option>
            <option value="available">Отметить «В наличии»</option><option value="unavailable">Отметить «Нет в наличии»</option>
            <option value="publish">Опубликовать</option><option value="hide">Скрыть</option><option value="draft">В черновики</option>
            <option value="popular_on">Сделать популярными</option><option value="popular_off">Убрать из популярных</option>
            <option value="new_on">Отметить новинкой</option><option value="new_off">Снять «Новинка»</option>
            <option value="move">Переместить в категорию →</option>
          </select>
          <select name="target" defaultValue="" aria-label="Категория для перемещения" className="adm-input !w-auto"><option value="">Категория (для перемещения)</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          <button type="submit" className="btn btn-ghost btn-sm">Применить</button>
        </div>

        {rows.length === 0 ? (
          <div className="adm-card p-8 text-center text-milk/70">{filtered ? "По вашему запросу блюд не найдено." : "Блюд пока нет."}</div>
        ) : (
          <ul className="space-y-2">
            <li className="hidden px-4 text-xs font-semibold text-milk/45 lg:grid lg:grid-cols-[2rem_minmax(0,2.4fr)_1.4fr_6rem_10rem_9rem] lg:gap-3" aria-hidden="true">
              <span /><span>Название</span><span>Категория</span><span>Цена</span><span>Статус</span><span />
            </li>
            {rows.map((d) => (
              <li key={d.id} className="adm-card grid grid-cols-[2rem_1fr] items-center gap-x-3 gap-y-2 p-3 lg:grid-cols-[2rem_minmax(0,2.4fr)_1.4fr_6rem_10rem_9rem]">
                <input type="checkbox" name="ids" value={d.id} aria-label={`Выбрать ${d.name}`} className="adm-check" />
                <div className="min-w-0">
                  <Link href={`/admin/menu/${d.id}`} className="font-bold hover:text-gold">{d.name}</Link>
                  {d.name_alt && <p className="truncate text-sm text-milk/55">{d.name_alt}</p>}
                  <p className="mt-1 flex flex-wrap gap-1">
                    {d.is_popular && <span className="pill">Популярное</span>}{d.is_new && <span className="pill">Новинка</span>}
                    {d.availability === "out_of_stock" && <span className="pill">Нет в наличии</span>}
                    {d.needs_review && <span className="pill border-gold text-gold">Проверить</span>}
                    {d.is_age_restricted && <span className="pill border-gold text-gold">18+ без онлайн-заказа</span>}
                  </p>
                </div>
                <p className="col-start-2 text-sm text-milk/70 lg:col-start-auto">{d.category_name ?? <span className="text-milk/40">без категории</span>}</p>
                <p className="col-start-2 font-bold text-gold lg:col-start-auto">{d.price_tzs == null ? <span className="font-normal text-milk/40">нет цены</span> : formatTzs(d.price_tzs)}</p>
                <p className="col-start-2 lg:col-start-auto"><span className={`pill pill-${d.status}`}>{STATUS_LABEL[d.status]}</span></p>
                <p className="col-start-2 flex gap-2 lg:col-start-auto lg:justify-end">
                  <Link href={`/admin/menu/${d.id}`} className="btn btn-ghost btn-sm">Изменить</Link>
                  <Link href={`/admin/preview/dish/${d.id}`} className="btn btn-ghost btn-sm">Вид</Link>
                </p>
              </li>
            ))}
          </ul>
        )}
      </form>

      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Страницы">
          {page > 1 ? <Link href={link(page - 1)} className="btn btn-ghost btn-sm">← Назад</Link> : <span />}
          <span className="text-milk/60">Страница {page} из {pages}</span>
          {page < pages ? <Link href={link(page + 1)} className="btn btn-ghost btn-sm">Дальше →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
