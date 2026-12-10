import { Input, SettingsPage } from "@/components/admin/SettingsPage";
import { requirePermission } from "@/lib/auth/guard";
import { saveContactsAction } from "@/lib/admin/settings-actions";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ContactsAdminPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const [sp, s] = await Promise.all([searchParams, getSettings()]);
  return (
    <SettingsPage title="Контакты" intro="Эти данные показываются в разделе «Контакты» и в подвале сайта." sp={sp}>
      <form action={saveContactsAction} className="adm-card space-y-4 p-5">
        <Input label="Телефон" name="phone" defaultValue={s.phone} type="tel" />
        <Input label="Адрес" name="address" defaultValue={s.address} />
        <Input label="Ссылка на карту" name="map_url" defaultValue={s.mapUrl} hint="Ссылка из 2ГИС или Google Карт, начинается с https://" />
        <Input label="Instagram" name="instagram_url" defaultValue={s.instagramUrl} hint="https://instagram.com/…  Пусто: ссылка не показывается." />
        <Input label="Другие соцсети" name="social_links" textarea defaultValue={s.socialLinks.map((x) => `${x.label} | ${x.url}`).join("\n")} hint="Каждая с новой строки: Название | https://ссылка" />
        <Input label="Текст в разделе контактов" name="contact_text" textarea maxLength={1000} defaultValue={s.contactText} />
        <button type="submit" className="btn btn-gold">Сохранить</button>
      </form>
    </SettingsPage>
  );
}
