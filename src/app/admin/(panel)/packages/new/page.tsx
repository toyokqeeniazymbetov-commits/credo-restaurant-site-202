import { Flash } from "@/components/admin/Flash";
import { PackageForm } from "@/components/admin/PackageForm";
import { requirePermission } from "@/lib/auth/guard";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewPackagePage({ searchParams }: { searchParams: Promise<{ kind?: string; e?: string }> }) {
  await requirePermission("bookings.manage");
  const sp = await searchParams; const kind = sp.kind === "sadaqa" ? "sadaqa" : "banquet";
  const halls = await query<{ id: string; name: string }>("SELECT id, name FROM event_halls ORDER BY name");
  return (
    <div className="max-w-3xl"><h1 className="h2 mb-6">Новое предложение: {kind === "banquet" ? "банкет" : "садақа"}</h1><Flash e={sp.e} />
      <PackageForm halls={halls} v={{ kind, name: kind === "banquet" ? "Банкет" : "Садақа", subtitle: "", price: "", max_guests: kind === "banquet" ? "96" : "180", hall_id: "", sections: "", internal_note: "", sort_order: "100", status: "draft" }} /></div>
  );
}
