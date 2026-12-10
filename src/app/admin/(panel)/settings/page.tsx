import { Input, SettingsPage } from "@/components/admin/SettingsPage";
import { requirePermission } from "@/lib/auth/guard";
import { saveGeneralAction } from "@/lib/admin/settings-actions";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function GeneralSettingsPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const [sp, s] = await Promise.all([searchParams, getSettings()]);
  return (
    <SettingsPage title="Настройки сайта" intro="Название, слоган и информация о ресторане." sp={sp}>
      <form action={saveGeneralAction} className="adm-card space-y-4 p-5">
        <Input label="Название ресторана" name="restaurant_name" defaultValue={s.restaurantName} maxLength={80} />
        <Input label="Слоган" name="tagline" defaultValue={s.tagline} maxLength={120} />
        <Input label="О ресторане" name="about_text" textarea maxLength={1500} defaultValue={s.aboutText} hint="Показывается в разделе «О ресторане» на главной." />
        <button type="submit" className="btn btn-gold">Сохранить</button>
      </form>
    </SettingsPage>
  );
}
