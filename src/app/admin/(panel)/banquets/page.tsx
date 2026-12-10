import { PackageList } from "@/components/admin/PackageList";
import { requirePermission } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("bookings.manage");
  return <PackageList kind="banquet" sp={await searchParams} />;
}
