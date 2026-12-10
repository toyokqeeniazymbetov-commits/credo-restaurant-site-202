import { PhotoManager } from "@/components/admin/PhotoManager";
import { Input, SettingsPage } from "@/components/admin/SettingsPage";
import { requirePermission } from "@/lib/auth/guard";
import { siteImage } from "@/lib/admin/photos-db";
import { saveHeroAction } from "@/lib/admin/settings-actions";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function DesignPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const [sp, s, hero] = await Promise.all([searchParams, getSettings(), siteImage("hero")]);
  return (
    <SettingsPage title="Дизайн и оформление" intro="Главный экран сайта: заголовок, описание и фотография ресторана." sp={sp}>
      <form action={saveHeroAction} className="adm-card space-y-4 p-5">
        <Input label="Заголовок главного экрана" name="hero_title" defaultValue={s.heroTitle} maxLength={120} />
        <Input label="Описание под заголовком" name="hero_text" textarea maxLength={300} defaultValue={s.heroText} />
        <button type="submit" className="btn btn-gold">Сохранить</button>
      </form>
      <section className="adm-card mt-6 p-5">
        <h2 className="mb-3 font-bold">Фотография главного экрана</h2>
        <PhotoManager kind="site" targetId="hero" photos={hero} storageReady={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} />
        <p className="mt-3 text-xs text-milk/50">Загружайте только настоящие фотографии CREDO. Без фото показывается тёмное оформление.</p>
      </section>
    </SettingsPage>
  );
}
