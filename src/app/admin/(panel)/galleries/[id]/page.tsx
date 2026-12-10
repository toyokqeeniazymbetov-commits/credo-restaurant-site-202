import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/Flash";
import { GalleryForm } from "@/components/admin/GalleryForm";
import { PhotoManager } from "@/components/admin/PhotoManager";
import { requirePermission } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin/util";
import { listPhotos } from "@/lib/admin/photos-db";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function GalleryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const { id } = await params; const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const g = (await query<{ id: string; name: string; description: string | null; sort_order: number; status: string }>("SELECT id, name, description, sort_order, status FROM galleries WHERE id = $1", [id]))[0];
  if (!g) notFound();
  const photos = await listPhotos("gallery", id);
  return (
    <div className="max-w-3xl"><h1 className="h2 mb-6">{g.name}</h1><Flash m={sp.m} e={sp.e} />
      <GalleryForm v={{ id: g.id, name: g.name, description: g.description ?? "", sort_order: String(g.sort_order), status: g.status }} />
      <section className="adm-card mt-6 p-5"><h2 className="mb-3 font-bold">Фотографии</h2><PhotoManager kind="gallery" targetId={g.id} photos={photos} storageReady={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} /></section>
    </div>
  );
}
