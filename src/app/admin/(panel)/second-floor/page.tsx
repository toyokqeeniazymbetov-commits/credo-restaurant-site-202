import { ZoneAdmin } from "@/components/admin/ZoneAdmin";
import { requirePermission } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("bookings.manage");
  return <ZoneAdmin slug="second-floor" sp={await searchParams} />;
}
