import { SettingsPage } from "@/components/admin/SettingsPage";
import { ConfirmButton } from "../users/ConfirmButton";
import { requirePermission } from "@/lib/auth/guard";
import { addExceptionAction, deleteExceptionAction, saveHoursAction } from "@/lib/admin/settings-actions";
import { query } from "@/lib/db";
import { getSettings, getWorkingHours } from "@/lib/queries";

export const dynamic = "force-dynamic";
const DAYS = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];

export default async function HoursPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const [sp, s, hours, ex] = await Promise.all([
    searchParams, getSettings(), getWorkingHours(),
    query<{ id: string; on_date: string; is_closed: boolean; opens: string | null; closes: string | null; note: string | null }>(
      `SELECT id, to_char(on_date, 'YYYY-MM-DD') AS on_date, is_closed, to_char(opens_at, 'HH24:MI') AS opens, to_char(closes_at, 'HH24:MI') AS closes, note
       FROM schedule_exceptions WHERE on_date >= current_date - 1 ORDER BY on_date`),
  ]);
  const byDay = new Map(hours.map((h) => [h.day_of_week, h]));
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <SettingsPage title="Рабочее время и доступность" intro="Часы работы показываются на сайте. Здесь же можно временно закрыть ресторан, доставку или самовывоз." sp={sp}>
      <form action={saveHoursAction} className="adm-card space-y-5 p-5">
        <div className="space-y-2">
          {order.map((d) => {
            const h = byDay.get(d);
            return (
              <div key={d} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[8rem_1fr_1fr_auto]">
                <span className="font-semibold">{DAYS[d]}</span>
                <label className="flex items-center gap-2 text-sm sm:order-last"><input type="checkbox" name={`closed_${d}`} defaultChecked={h?.is_closed} className="adm-check" />Выходной</label>
                <input type="time" name={`open_${d}`} defaultValue={h?.opens_at ?? ""} aria-label={`${DAYS[d]}: открытие`} className="adm-input" />
                <input type="time" name={`close_${d}`} defaultValue={h?.closes_at ?? ""} aria-label={`${DAYS[d]}: закрытие`} className="adm-input" />
              </div>
            );
          })}
        </div>
        <div className="space-y-1 border-t border-milk/10 pt-4">
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="restaurant_open" defaultChecked={s.restaurantOpen} className="adm-check" />Ресторан принимает заказы и бронирования</label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="delivery_enabled" defaultChecked={s.deliveryEnabled} className="adm-check" />Доставка включена</label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="pickup_enabled" defaultChecked={s.pickupEnabled} className="adm-check" />Самовывоз включён</label>
          <p className="text-xs text-milk/50">Если снять первую галочку, на сайте появится пометка «временно закрыт», а оформление заказов остановится.</p>
        </div>
        <button type="submit" className="btn btn-gold">Сохранить</button>
      </form>

      <section className="adm-card mt-6 p-5">
        <h2 className="mb-3 font-bold">Выходные и особый график</h2>
        <form action={addExceptionAction} className="grid gap-3 sm:grid-cols-2">
          <input type="date" name="date" required aria-label="Дата" className="adm-input" />
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="closed" defaultChecked className="adm-check" />Закрыто весь день</label>
          <input type="time" name="opens" aria-label="Открытие" className="adm-input" /><input type="time" name="closes" aria-label="Закрытие" className="adm-input" />
          <input name="note" maxLength={200} placeholder="Заметка (например, праздник)" className="adm-input sm:col-span-2" />
          <button type="submit" className="btn btn-gold btn-sm sm:col-span-2">Добавить</button>
        </form>
        {ex.length > 0 && (
          <ul className="mt-4 divide-y divide-milk/10">
            {ex.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span><b>{x.on_date}</b>: {x.is_closed ? "закрыто" : `${x.opens}–${x.closes}`}{x.note ? ` · ${x.note}` : ""}</span>
                <form action={deleteExceptionAction}><input type="hidden" name="id" value={x.id} /><ConfirmButton message="Удалить запись?" className="btn btn-ghost btn-danger btn-sm">Удалить</ConfirmButton></form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </SettingsPage>
  );
}
