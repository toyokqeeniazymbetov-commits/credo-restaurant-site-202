import Link from "next/link";
import { savePackageAction } from "@/lib/admin/venue-actions";

export interface PackageValues { id?: string; kind: string; name: string; subtitle: string; price: string; max_guests: string; hall_id: string; sections: string; internal_note: string; sort_order: string; status: string }

export function PackageForm({ v, halls }: { v: PackageValues; halls: { id: string; name: string }[] }) {
  return (
    <form action={savePackageAction} className="adm-card grid gap-4 p-5 sm:grid-cols-2">
      {v.id ? <input type="hidden" name="id" value={v.id} /> : <input type="hidden" name="kind" value={v.kind} />}
      <div><label className="adm-label" htmlFor="p-name">Название *</label><input id="p-name" name="name" required maxLength={100} defaultValue={v.name} className="adm-input" /></div>
      <div><label className="adm-label" htmlFor="p-sub">Подзаголовок</label><input id="p-sub" name="subtitle" maxLength={150} defaultValue={v.subtitle} className="adm-input" /></div>
      <div><label className="adm-label" htmlFor="p-price">Цена за человека, ₸ *</label><input id="p-price" name="price" required inputMode="numeric" defaultValue={v.price} className="adm-input" /></div>
      <div><label className="adm-label" htmlFor="p-max">Максимум гостей *</label><input id="p-max" name="max_guests" required inputMode="numeric" defaultValue={v.max_guests} className="adm-input" /></div>
      <div><label className="adm-label" htmlFor="p-hall">Зал</label><select id="p-hall" name="hall_id" defaultValue={v.hall_id} className="adm-input"><option value="">— не выбран —</option>{halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></div>
      <div><label className="adm-label" htmlFor="p-status">Статус</label><select id="p-status" name="status" defaultValue={v.status} className="adm-input"><option value="published">Опубликовано</option><option value="draft">Черновик</option><option value="hidden">Скрыто</option></select></div>
      <div className="sm:col-span-2"><label className="adm-label" htmlFor="p-sec">Состав</label>
        <textarea id="p-sec" name="sections" rows={16} defaultValue={v.sections} className="adm-input !min-h-64 font-mono text-sm" />
        <p className="mt-1 text-xs text-milk/50">Раздел: «## Название | пояснение», пункты: «- Пункт». Пример: «## Салаты | 3 вида на выбор» и ниже строки «- Цезарь с курицей».</p></div>
      <div className="sm:col-span-2"><label className="adm-label" htmlFor="p-note">Внутренняя заметка (не видна на сайте)</label><input id="p-note" name="internal_note" maxLength={500} defaultValue={v.internal_note} className="adm-input" /></div>
      <div><label className="adm-label" htmlFor="p-sort">Порядок</label><input id="p-sort" name="sort_order" inputMode="numeric" defaultValue={v.sort_order} className="adm-input" /></div>
      <div className="flex items-end gap-2 sm:col-span-2"><button type="submit" className="btn btn-gold btn-sm">Сохранить</button><Link href={v.kind === "banquet" ? "/admin/banquets" : "/admin/sadaqa"} className="btn btn-ghost btn-sm">Отменить</Link></div>
    </form>
  );
}
