import { BoothForm } from "@/components/admin/BoothForm";
import { Flash } from "@/components/admin/Flash";
import { requirePermission } from "@/lib/auth/guard";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewBoothPage({ searchParams }: { searchParams: Promise<{ zone?: string; e?: string }> }) {
  await requirePermission("bookings.manage");
  const sp = await searchParams;
  const zones = await query<{ id: string; name: string; slug: string }>("SELECT id, name, slug FROM zones ORDER BY sort_order");
  const z = zones.find((x) => x.slug === sp.zone) ?? zones[0];
  return (
    <div className="max-w-2xl"><h1 className="h2 mb-6">Новая кабинка</h1><Flash e={sp.e} />
      <BoothForm zones={zones} back={`/admin/${z?.slug ?? "first-floor"}`} v={{ zone_id: z?.id ?? "", name: "", number: "", capacity: "", description: "", sort_order: "0", entry_fee_tzs: "10000", is_available: true, is_active: true }} /></div>
  );
}
