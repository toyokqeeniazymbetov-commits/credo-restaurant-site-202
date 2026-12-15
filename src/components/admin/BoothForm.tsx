import Link from "next/link";
import { ConfirmButton } from "@/app/admin/(panel)/users/ConfirmButton";
import { deleteBoothAction, saveBoothAction } from "@/lib/admin/venue-actions";

export interface BoothValues { id?: string; zone_id: string; name: string; number: string; capacity: string; description: string; sort_order: string; entry_fee_tzs: string; is_available: boolean; is_active: boolean }

export function BoothForm({ v, zones, back }: { v: BoothValues; zones: { id: string; name: string }[]; back: string }) {
  return (
    <>
      <form action={saveBoothAction} className="adm-card grid gap-4 p-5 sm:grid-cols-2">
        {v.id && <input type="hidden" name="id" value={v.id} />}
        <div className="sm:col-span-2"><label className="adm-label" htmlFor="b-zone">Этаж / зона</label><select id="b-zone" name="zone_id" defaultValue={v.zone_id} className="adm-input">{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>
        <div><label className="adm-label" htmlFor="b-name">Название *</label><input id="b-name" name="name" required maxLength={80} defaultValue={v.name} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="b-num">Номер</label><input id="b-num" name="number" maxLength={20} defaultValue={v.number} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="b-cap">Вместимость *</label><input id="b-cap" name="capacity" required inputMode="numeric" defaultValue={v.capacity} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="b-fee">Цена входа, ₸</label><input id="b-fee" name="entry_fee_tzs" required inputMode="numeric" defaultValue={v.entry_fee_tzs} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="b-sort">Порядок</label><input id="b-sort" name="sort_order" inputMode="numeric" defaultValue={v.sort_order} className="adm-input" /></div>
        <div className="sm:col-span-2"><label className="adm-label" htmlFor="b-desc">Описание</label><textarea id="b-desc" name="description" maxLength={1000} defaultValue={v.description} className="adm-input" /></div>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="is_available" defaultChecked={v.is_available} className="adm-check" />Доступна для бронирования</label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="is_active" defaultChecked={v.is_active} className="adm-check" />Показывать на сайте</label>
        <div className="flex gap-2 sm:col-span-2"><button type="submit" className="btn btn-gold btn-sm">Сохранить</button><Link href={back} className="btn btn-ghost btn-sm">Отменить</Link></div>
      </form>
      {v.id && (
        <section className="adm-card mt-6 p-5"><h2 className="font-bold">Удаление</h2>
          <p className="mt-1 text-sm text-milk/60">Если у кабинки есть история бронирований, она будет отключена, а не удалена.</p>
          <form action={deleteBoothAction} className="mt-3"><input type="hidden" name="id" value={v.id} />
            <ConfirmButton message="Удалить кабинку? Фото кабинки тоже будут удалены." className="btn btn-ghost btn-danger btn-sm">Удалить кабинку</ConfirmButton></form></section>
      )}
    </>
  );
}
