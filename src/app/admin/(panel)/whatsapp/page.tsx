import { Input, SettingsPage } from "@/components/admin/SettingsPage";
import { requirePermission } from "@/lib/auth/guard";
import { saveWhatsappAction } from "@/lib/admin/settings-actions";
import { whatsappDigits } from "@/lib/contact";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function WhatsappAdminPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const [sp, s] = await Promise.all([searchParams, getSettings()]);
  const digits = whatsappDigits(s.whatsappNumber);
  return (
    <SettingsPage title="WhatsApp" intro="На этот номер клиенты отправляют заказы и заявки на бронирование. Сообщение формируется автоматически, клиент нажимает «Отправить» сам." sp={sp}>
      <form action={saveWhatsappAction} className="adm-card space-y-4 p-5">
        <Input label="Номер WhatsApp" name="whatsapp_number" type="tel" defaultValue={s.whatsappNumber} placeholder="+7 700 597 60 64" hint="Номер сохраняется в международном формате. «8 700…» автоматически превращается в «+7 700…»." />
        <button type="submit" className="btn btn-gold">Сохранить</button>
      </form>
      {digits && <p className="mt-4 text-sm text-milk/60">Ссылка для проверки: <a className="underline" href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer">wa.me/{digits}</a></p>}
    </SettingsPage>
  );
}
