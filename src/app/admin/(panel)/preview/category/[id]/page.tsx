import Link from "next/link";
import { notFound } from "next/navigation";
import { MenuBrowser } from "@/components/menu/MenuBrowser";
import { requirePermission } from "@/lib/auth/guard";
import { previewCategory } from "@/lib/admin/menu-db";
import { isUuid } from "@/lib/admin/util";

export const dynamic = "force-dynamic";

export default async function CategoryPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("content.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const p = await previewCategory(id);
  if (!p) notFound();
  return (
    <div>
      <div className="adm-card mb-6 flex flex-wrap items-center justify-between gap-3 border-gold/50 p-4">
        <p className="text-sm">Предпросмотр раздела «{p.title}». Здесь видны все блюда, включая черновики. Посетители увидят только опубликованные ({p.published} из {p.total}).</p>
        <Link href={`/admin/categories/${id}`} className="btn btn-ghost btn-sm">← К категории</Link>
      </div>
      {p.dishes.length === 0 ? <p className="py-10 text-center text-milk/60">В категории пока нет блюд.</p> : <MenuBrowser categories={p.categories} dishes={p.dishes} hideSearch />}
    </div>
  );
}
