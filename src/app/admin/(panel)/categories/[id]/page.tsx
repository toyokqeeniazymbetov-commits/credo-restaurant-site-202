import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/Flash";
import { PhotoManager } from "@/components/admin/PhotoManager";
import { requirePermission } from "@/lib/auth/guard";
import { categoryOptions, getCategory } from "@/lib/admin/menu-db";
import { isUuid } from "@/lib/admin/util";
import { isRestrictedName } from "@/lib/restricted";
import { CategoryForm } from "../CategoryForm";

export const dynamic = "force-dynamic";

export default async function EditCategoryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  await requirePermission("content.manage");
  const { id } = await params;
  const { m } = await searchParams;
  if (!isUuid(id)) notFound();
  const cat = await getCategory(id);
  if (!cat) notFound();
  const parents = await categoryOptions({ onlyTop: true, excludeId: id });
  const parent = cat.parent_id ? await getCategory(cat.parent_id) : null;
  const restricted = cat.is_age_restricted || Boolean(parent?.is_age_restricted) || isRestrictedName(cat.name) || isRestrictedName(parent?.name);

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <h1 className="h2">{cat.name}</h1>
        <div className="flex gap-2">
          <Link href={`/admin/preview/category/${cat.id}`} className="btn btn-ghost btn-sm">Предпросмотр</Link>
          <Link href={`/admin/categories/new?parent=${cat.id}`} className="btn btn-ghost btn-sm">+ Подкатегория</Link>
        </div>
      </div>
      <Flash m={m} />
      <CategoryForm id={cat.id} parents={parents} hasChildren={cat.children_count > 0} restricted={restricted} initial={{
        name: cat.name, name_alt: cat.name_alt ?? "", description: cat.description ?? "", icon: cat.icon ?? "", parent_id: cat.parent_id ?? "",
        sort_order: String(cat.sort_order), status: cat.status, allow_online_order: cat.allow_online_order ? "on" : "",
      }} />
      <section id="photos" className="adm-card mt-10 p-4 sm:p-5">
        <h2 className="mb-3 font-bold">Обложка категории</h2>
        <PhotoManager kind="category" targetId={cat.id} storageReady={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
          photos={cat.cover_media_id && cat.cover_url ? [{ id: cat.cover_media_id, url: cat.cover_url, isMain: true }] : []} />
      </section>
    </div>
  );
}
