import { Flash } from "@/components/admin/Flash";
import { GalleryForm } from "@/components/admin/GalleryForm";
import { requirePermission } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function NewGalleryPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  await requirePermission("content.manage");
  const sp = await searchParams;
  return <div className="max-w-2xl"><h1 className="h2 mb-6">Новая галерея</h1><Flash e={sp.e} /><GalleryForm v={{ name: "", description: "", sort_order: "100", status: "published" }} /></div>;
}
