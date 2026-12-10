import { PhotoManager } from "@/components/admin/PhotoManager";
import { SettingsPage } from "@/components/admin/SettingsPage";
import { requirePermission } from "@/lib/auth/guard";
import { siteImage } from "@/lib/admin/photos-db";

export const dynamic = "force-dynamic";

export default async function BrandPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const [sp, light, dark, fav] = await Promise.all([searchParams, siteImage("logo-light"), siteImage("logo-dark"), siteImage("favicon")]);
  const ready = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  return (
    <SettingsPage title="Логотип и фирменный стиль" intro="Если логотип не загружен, на сайте показывается текст CREDO. Загруженный логотип автоматически обновляется в шапке, подвале и мобильном меню." sp={sp}>
      <div className="space-y-6">
        <section className="adm-card p-5"><h2 className="mb-1 font-bold">Логотип для тёмного фона</h2><p className="mb-3 text-sm text-milk/60">Используется на сайте (светлый логотип).</p><PhotoManager kind="site" targetId="logo-light" photos={light} storageReady={ready} /></section>
        <section className="adm-card p-5"><h2 className="mb-1 font-bold">Логотип для светлого фона</h2><p className="mb-3 text-sm text-milk/60">Сохраняется для светлых макетов и печати.</p><PhotoManager kind="site" targetId="logo-dark" photos={dark} storageReady={ready} /></section>
        <section className="adm-card p-5"><h2 className="mb-1 font-bold">Favicon</h2><p className="mb-3 text-sm text-milk/60">Значок во вкладке браузера (квадратное изображение).</p><PhotoManager kind="site" targetId="favicon" photos={fav} storageReady={ready} /></section>
      </div>
    </SettingsPage>
  );
}
