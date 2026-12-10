import Link from "next/link";
import { saveGalleryAction } from "@/lib/admin/venue-actions";

export function GalleryForm({ v }: { v: { id?: string; name: string; description: string; sort_order: string; status: string } }) {
  return (
    <form action={saveGalleryAction} className="adm-card grid gap-4 p-5 sm:grid-cols-2">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <div className="sm:col-span-2"><label className="adm-label" htmlFor="g-name">Название *</label><input id="g-name" name="name" required maxLength={80} defaultValue={v.name} className="adm-input" /></div>
      <div className="sm:col-span-2"><label className="adm-label" htmlFor="g-desc">Описание</label><textarea id="g-desc" name="description" maxLength={500} defaultValue={v.description} className="adm-input" /></div>
      <div><label className="adm-label" htmlFor="g-sort">Порядок</label><input id="g-sort" name="sort_order" inputMode="numeric" defaultValue={v.sort_order} className="adm-input" /></div>
      <div><label className="adm-label" htmlFor="g-status">Статус</label><select id="g-status" name="status" defaultValue={v.status} className="adm-input"><option value="published">Опубликована</option><option value="draft">Черновик</option><option value="hidden">Скрыта</option></select></div>
      <div className="flex gap-2 sm:col-span-2"><button type="submit" className="btn btn-gold btn-sm">Сохранить</button><Link href="/admin/galleries" className="btn btn-ghost btn-sm">Отменить</Link></div>
    </form>
  );
}
