import Link from "next/link";
import { Flash } from "@/components/admin/Flash";
import { requirePermission } from "@/lib/auth/guard";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function GalleriesPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const sp = await searchParams;
  const rows = await query<{ id: string; name: string; status: string; n: number }>("SELECT g.id, g.name, g.status, (SELECT count(*)::int FROM gallery_images i WHERE i.gallery_id = g.id) AS n FROM galleries g ORDER BY g.sort_order, g.name");
  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="h2">Галереи</h1><Link href="/admin/galleries/new" className="btn btn-gold btn-sm">Добавить галерею</Link></div>
      <Flash m={sp.m} e={sp.e} />
      <ul className="space-y-2">{rows.map((g) => (
        <li key={g.id}><Link href={`/admin/galleries/${g.id}`} className="adm-card flex items-center justify-between gap-3 p-4 hover:border-gold/60">
          <span><b>{g.name}</b><span className="block text-sm text-milk/55">Фото: {g.n}</span></span>
          <span className={`pill pill-${g.status}`}>{g.status === "published" ? "Опубликована" : g.status === "draft" ? "Черновик" : "Скрыта"}</span></Link></li>))}</ul>
      <p className="mt-3 text-xs text-milk/50">Пустые галереи на сайте не показываются.</p>
    </div>
  );
}
