import Link from "next/link";
import { Flash } from "@/components/admin/Flash";
import { requirePermission } from "@/lib/auth/guard";
import { listCategories } from "@/lib/admin/menu-db";
import { normalize } from "@/lib/menu-logic";
import { moveCategoryAction, setCategoryStatusAction } from "./actions";

export const dynamic = "force-dynamic";

const LABEL = { published: "Опубликована", draft: "Черновик", hidden: "Скрыта" } as const;

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ m?: string; q?: string; status?: string }> }) {
  await requirePermission("content.manage");
  const sp = await searchParams;
  const q = normalize(sp.q ?? "");
  const all = await listCategories();
  const list = all.filter((c) => (!q || normalize(`${c.name} ${c.name_alt ?? ""}`).includes(q)) && (!sp.status || c.status === sp.status));
  const active = Boolean(q || sp.status);

  return (
    <div className="max-w-4xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="h2">Категории</h1>
        <Link href="/admin/categories/new" className="btn btn-gold">Добавить категорию</Link>
      </div>
      <Flash m={sp.m} />
      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem_auto]">
        <input name="q" defaultValue={sp.q} placeholder="Поиск категории" aria-label="Поиск категории" className="adm-input" />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Статус" className="adm-input"><option value="">Любой статус</option><option value="published">Опубликованные</option><option value="draft">Черновики</option><option value="hidden">Скрытые</option></select>
        <div className="flex gap-2"><button className="btn btn-gold btn-sm" type="submit">Найти</button>{active && <Link href="/admin/categories" className="btn btn-ghost btn-sm">Сбросить</Link>}</div>
      </form>

      {list.length === 0 ? <div className="adm-card p-8 text-center text-milk/70">{active ? "Категорий по запросу не найдено." : "Категорий пока нет."}</div> : (
        <ul className="space-y-2">
          {list.map((c) => (
            <li key={c.id} className={`adm-card p-3 sm:p-4 ${c.depth ? "ml-5 border-l-2 border-l-gold/50" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold">{c.depth ? "↳ " : ""}{c.name}</p>
                  {c.name_alt && <p className="text-sm text-milk/55">{c.name_alt}</p>}
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-milk/60">
                    <span className={`pill pill-${c.status}`}>{LABEL[c.status]}</span>
                    <span>Блюд: {c.dish_count} (опубликовано {c.published_count})</span>
                    {c.children_count > 0 && <span>· подкатегорий: {c.children_count}</span>}
                    {!c.allow_online_order && <span className="pill border-gold text-gold">Без онлайн-заказа</span>}
                  </p>
                </div>
                {!active && (
                  <div className="flex gap-1">
                    {(["up", "down"] as const).map((dir) => (
                      <form key={dir} action={moveCategoryAction}>
                        <input type="hidden" name="id" value={c.id} /><input type="hidden" name="dir" value={dir} />
                        <button type="submit" className="btn btn-ghost btn-sm !px-3" aria-label={dir === "up" ? `${c.name}: выше` : `${c.name}: ниже`}>{dir === "up" ? "↑" : "↓"}</button>
                      </form>
                    ))}
                  </div>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/admin/categories/${c.id}`} className="btn btn-ghost btn-sm">Изменить</Link>
                <Link href={`/admin/menu?category=${c.id}`} className="btn btn-ghost btn-sm">Блюда</Link>
                <Link href={`/admin/preview/category/${c.id}`} className="btn btn-ghost btn-sm">Предпросмотр</Link>
                <form action={setCategoryStatusAction}>
                  <input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value={c.status === "published" ? "hidden" : "published"} />
                  <button type="submit" className="btn btn-ghost btn-sm">{c.status === "published" ? "Скрыть" : "Опубликовать"}</button>
                </form>
                <Link href={`/admin/categories/${c.id}/delete`} className="btn btn-ghost btn-danger btn-sm">Удалить</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
