import Link from "next/link";
import { notFound } from "next/navigation";
import { MenuBrowser } from "@/components/menu/MenuBrowser";
import { requirePermission } from "@/lib/auth/guard";
import { previewDish } from "@/lib/admin/menu-db";
import { isUuid } from "@/lib/admin/util";

export const dynamic = "force-dynamic";

export default async function DishPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("content.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const p = await previewDish(id);
  if (!p) notFound();
  const notes = [
    p.status !== "published" && "Блюдо не опубликовано: посетители его не видят.",
    !p.hasCategory && "Не выбрана категория: опубликовать нельзя.",
    p.priceMissing && "Не указана цена: опубликовать нельзя (в предпросмотре показано «0 ₸»).",
  ].filter(Boolean);
  return (
    <div>
      <div className="adm-card mb-6 flex flex-wrap items-center justify-between gap-3 border-gold/50 p-4">
        <div className="text-sm">
          <p>Предпросмотр блюда «{p.title}»: карточка в меню и окно с подробностями (откроется автоматически).</p>
          {notes.map((n) => <p key={String(n)} className="mt-1 text-gold">{n}</p>)}
        </div>
        <Link href={`/admin/menu/${id}`} className="btn btn-ghost btn-sm">← К редактированию</Link>
      </div>
      <MenuBrowser categories={p.categories} dishes={p.dishes} initialOpenId={id} hideSearch />
    </div>
  );
}
