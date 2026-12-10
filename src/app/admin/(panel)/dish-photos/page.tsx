import Link from "next/link";
import { SmartImage } from "@/components/site/SmartImage";
import { requirePermission } from "@/lib/auth/guard";
import { listDishes } from "@/lib/admin/menu-db";

export const dynamic = "force-dynamic";

export default async function DishPhotosPage({ searchParams }: { searchParams: Promise<{ q?: string; flag?: string }> }) {
  await requirePermission("content.manage");
  const sp = await searchParams;
  const onlyMissing = sp.flag !== "all";
  const { rows, total } = await listDishes({ q: sp.q, flag: onlyMissing ? "nophoto" : undefined, sort: "order" });
  return (
    <div className="max-w-4xl">
      <h1 className="h2 mb-2">Фотографии блюд</h1>
      <p className="lead mb-6">Фото добавляются, заменяются и удаляются на странице блюда. Блюдо без фото показывается на сайте с заглушкой и спокойно публикуется.</p>
      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem_auto]">
        <input name="q" defaultValue={sp.q} placeholder="Поиск блюда" aria-label="Поиск" className="adm-input" />
        <select name="flag" defaultValue={sp.flag ?? "nophoto"} aria-label="Фильтр" className="adm-input"><option value="nophoto">Только без фото</option><option value="all">Все блюда</option></select>
        <button className="btn btn-gold btn-sm" type="submit">Показать</button>
      </form>
      <p className="mb-3 text-sm text-milk/60">Блюд: {total}</p>
      {rows.length === 0 ? <div className="adm-card p-8 text-center text-milk/70">{onlyMissing ? "У всех найденных блюд есть фото." : "Ничего не найдено."}</div> : (
        <ul className="space-y-2">
          {rows.map((d) => (
            <li key={d.id} className="adm-card flex items-center gap-3 p-3">
              <span className="relative size-14 shrink-0 overflow-hidden rounded-lg"><SmartImage src={null} alt="" sizes="56px" label="C" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{d.name}</p>
                <p className="text-sm text-milk/55">{d.category_name ?? "без категории"} · фото: {d.photos}</p>
              </div>
              <Link href={`/admin/menu/${d.id}#photos`} className="btn btn-ghost btn-sm">Фото</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
