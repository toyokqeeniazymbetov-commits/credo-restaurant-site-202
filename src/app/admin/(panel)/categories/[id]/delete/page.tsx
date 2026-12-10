import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "../../../users/ConfirmButton";
import { requirePermission } from "@/lib/auth/guard";
import { categoryOptions, getCategory } from "@/lib/admin/menu-db";
import { isUuid } from "@/lib/admin/util";
import { query } from "@/lib/db";
import { deleteCategoryAction, setCategoryStatusAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function DeleteCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("content.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const cat = await getCategory(id);
  if (!cat) notFound();
  const [options, sample] = await Promise.all([
    categoryOptions({ excludeId: id }),
    query<{ name: string }>("SELECT name FROM dishes WHERE category_id = $1 ORDER BY sort_order, name LIMIT 8", [id]),
  ]);
  const hasDishes = cat.dish_count > 0;

  return (
    <div className="max-w-2xl">
      <h1 className="h2 mb-2">Удалить категорию «{cat.name}»</h1>
      <div className="adm-card mt-6 space-y-4 p-5">
        {hasDishes ? (
          <>
            <p>В категории <b>{cat.dish_count}</b> {cat.dish_count === 1 ? "блюдо" : "блюд(а)"}. Блюда не удаляются: сначала выберите категорию, куда их переместить.</p>
            <ul className="list-disc pl-5 text-sm text-milk/70">
              {sample.map((s) => <li key={s.name}>{s.name}</li>)}
              {cat.dish_count > sample.length && <li>…и ещё {cat.dish_count - sample.length}</li>}
            </ul>
          </>
        ) : <p>В категории нет блюд.</p>}
        {cat.children_count > 0 && <p className="text-sm text-milk/70">Подкатегории ({cat.children_count}) не удаляются: они поднимутся на уровень выше.</p>}

        <form action={deleteCategoryAction} className="space-y-3">
          <input type="hidden" name="id" value={cat.id} />
          {hasDishes && (
            <div>
              <label htmlFor="move_to" className="adm-label">Переместить блюда в *</label>
              <select id="move_to" name="move_to" required defaultValue="" className="adm-input">
                <option value="" disabled>Выберите категорию…</option>
                {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <ConfirmButton message={`Удалить категорию «${cat.name}»${hasDishes ? " и переместить её блюда" : ""}? Это действие нельзя отменить.`} className="btn btn-ghost btn-danger btn-sm">
              {hasDishes ? "Переместить блюда и удалить категорию" : "Удалить категорию"}
            </ConfirmButton>
            <Link href="/admin/categories" className="btn btn-ghost btn-sm">Отменить</Link>
          </div>
        </form>

        {cat.status === "published" && (
          <form action={setCategoryStatusAction} className="border-t border-milk/10 pt-4">
            <p className="mb-2 text-sm text-milk/60">Не хотите удалять? Можно временно скрыть категорию.</p>
            <input type="hidden" name="id" value={cat.id} /><input type="hidden" name="status" value="hidden" />
            <button type="submit" className="btn btn-ghost btn-sm">Скрыть вместо удаления</button>
          </form>
        )}
      </div>
    </div>
  );
}
