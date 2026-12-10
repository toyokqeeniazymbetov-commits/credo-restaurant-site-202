import { notFound } from "next/navigation";
import { ADMIN_SECTIONS } from "@/lib/admin-nav";
import { can } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/** Заглушка для разделов, которые ещё не реализованы. Реализованные разделы имеют собственные страницы. */
export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const user = await requireUser();
  const { section } = await params;
  const item = ADMIN_SECTIONS.find((s) => s.slug === section && s.status === "soon");
  if (!item) notFound();
  if (item.perm && !can(user.role, item.perm)) notFound();

  return (
    <div className="max-w-2xl">
      <h1 className="h2">{item.label}</h1>
      <div className="adm-card mt-6 p-6">
        <p className="inline-block rounded-full border border-gold/60 px-3 py-1 text-sm font-semibold text-gold">В разработке</p>
        {item.about && <p className="mt-4 text-milk/80">Здесь будет: {item.about.charAt(0).toLowerCase() + item.about.slice(1)}</p>}
        {item.stage && <p className="mt-2 text-sm text-milk/50">Запланировано на этап {item.stage}.</p>}
      </div>
    </div>
  );
}
