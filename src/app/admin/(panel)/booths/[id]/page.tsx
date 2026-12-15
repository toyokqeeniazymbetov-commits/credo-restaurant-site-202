import { notFound } from "next/navigation";
import { BoothForm } from "@/components/admin/BoothForm";
import { Flash } from "@/components/admin/Flash";
import { PhotoManager } from "@/components/admin/PhotoManager";
import { requirePermission } from "@/lib/auth/guard";
import { isUuid } from "@/lib/admin/util";
import { listPhotos } from "@/lib/admin/photos-db";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function BoothPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("bookings.manage");
  const { id } = await params; const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const b = (await query<{ id: string; zone_id: string; name: string; number: string | null; capacity: number; entry_fee_tzs: number; description: string | null; sort_order: number; is_available: boolean; is_active: boolean; slug: string }>(
    "SELECT b.*, z.slug FROM booths b JOIN zones z ON z.id = b.zone_id WHERE b.id = $1", [id]))[0];
  if (!b) notFound();
  const [zones, photos] = await Promise.all([query<{ id: string; name: string }>("SELECT id, name FROM zones ORDER BY sort_order"), listPhotos("booth", id)]);
  return (
    <div className="max-w-2xl"><h1 className="h2 mb-6">{b.name}</h1><Flash m={sp.m} e={sp.e} />
      <BoothForm zones={zones} back={`/admin/${b.slug}`} v={{ id: b.id, zone_id: b.zone_id, name: b.name, number: b.number ?? "", capacity: String(b.capacity), description: b.description ?? "", sort_order: String(b.sort_order), entry_fee_tzs: String(b.entry_fee_tzs), is_available: b.is_available, is_active: b.is_active }} />
      <section className="adm-card mt-6 p-5"><h2 className="mb-3 font-bold">Фотографии кабинки</h2><PhotoManager kind="booth" targetId={b.id} photos={photos} storageReady={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} /></section>
    </div>
  );
}
