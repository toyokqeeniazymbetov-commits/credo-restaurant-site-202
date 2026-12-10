import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/Flash";
import { PackageForm } from "@/components/admin/PackageForm";
import { PhotoManager } from "@/components/admin/PhotoManager";
import { requirePermission } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin/util";
import { listPhotos } from "@/lib/admin/photos-db";
import { query } from "@/lib/db";
import { sectionsToText, type PkgSection } from "@/lib/events/sections";

export const dynamic = "force-dynamic";

export default async function PackagePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("bookings.manage");
  const { id } = await params; const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const p = (await query<{ id: string; kind: string; name: string; subtitle: string | null; price_per_person_tzs: number; max_guests: number; hall_id: string | null; sections: PkgSection[]; internal_note: string | null; sort_order: number; status: string }>("SELECT * FROM banquet_packages WHERE id = $1", [id]))[0];
  if (!p) notFound();
  const [halls, photos] = await Promise.all([query<{ id: string; name: string }>("SELECT id, name FROM event_halls ORDER BY name"), listPhotos("package", id)]);
  return (
    <div className="max-w-3xl"><h1 className="h2 mb-6">{p.name}: {p.subtitle ?? ""}</h1><Flash m={sp.m} e={sp.e} />
      <PackageForm halls={halls} v={{ id: p.id, kind: p.kind, name: p.name, subtitle: p.subtitle ?? "", price: String(p.price_per_person_tzs), max_guests: String(p.max_guests), hall_id: p.hall_id ?? "", sections: sectionsToText(p.sections), internal_note: p.internal_note ?? "", sort_order: String(p.sort_order), status: p.status }} />
      <section className="adm-card mt-6 p-5"><h2 className="mb-3 font-bold">Фотографии: зал, сервировка, расстановка столов</h2>
        <PhotoManager kind="package" targetId={p.id} photos={photos} storageReady={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} /></section>
    </div>
  );
}
