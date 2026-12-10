import { requireUser } from "@/lib/auth/guard";
import { query } from "@/lib/db";
import { formatTzs } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { denied } = await searchParams;

  let stats: { total: number; published: number; drafts: number; hidden: number; categories: number } | null = null;
  let review: { name: string }[] = [];
  try {
    const [d] = await query<{ total: number; published: number; drafts: number; hidden: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'published')::int AS published,
              count(*) FILTER (WHERE status = 'draft')::int AS drafts,
              count(*) FILTER (WHERE status = 'hidden')::int AS hidden FROM dishes`);
    const [c] = await query<{ n: number }>("SELECT count(*)::int AS n FROM categories");
    stats = { ...d, categories: c.n };
    review = await query<{ name: string }>("SELECT name FROM dishes WHERE needs_review ORDER BY name LIMIT 20");
  } catch (e) {
    console.error("[dashboard]", e instanceof Error ? e.message : e);
  }

  let biz: { orders: number; fresh: number; revenue: number; tables: number; banquets: number; sadaqa: number } | null = null;
  let top: { name: string; qty: number }[] = [];
  let daily: { d: string; n: number; sum: number }[] = [];
  try {
    const [b] = await query<{ orders: number; fresh: number; revenue: number; tables: number; banquets: number; sadaqa: number }>(
      `SELECT (SELECT count(*)::int FROM orders) AS orders,
              (SELECT count(*)::int FROM orders WHERE status IN ('new','awaiting_confirmation')) AS fresh,
              (SELECT COALESCE(sum(total_tzs), 0)::bigint::int FROM orders WHERE status <> 'cancelled') AS revenue,
              (SELECT count(*)::int FROM table_bookings WHERE status = 'pending') AS tables,
              (SELECT count(*)::int FROM event_bookings WHERE status = 'pending' AND kind = 'banquet') AS banquets,
              (SELECT count(*)::int FROM event_bookings WHERE status = 'pending' AND kind = 'sadaqa') AS sadaqa`);
    biz = b;
    top = await query<{ name: string; qty: number }>(
      `SELECT i.dish_name AS name, sum(i.quantity)::int AS qty FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.status <> 'cancelled' GROUP BY i.dish_name ORDER BY qty DESC, name LIMIT 5`);
    daily = await query<{ d: string; n: number; sum: number }>(
      `SELECT to_char(g.d, 'DD.MM') AS d, COALESCE(c.n, 0)::int AS n, COALESCE(c.sum, 0)::int AS sum
       FROM generate_series((now() AT TIME ZONE 'Asia/Almaty')::date - 13, (now() AT TIME ZONE 'Asia/Almaty')::date, interval '1 day') AS g(d)
       LEFT JOIN (SELECT (created_at AT TIME ZONE 'Asia/Almaty')::date AS day, count(*) AS n, sum(total_tzs) AS sum FROM orders WHERE status <> 'cancelled' GROUP BY 1) c ON c.day = g.d::date ORDER BY g.d`);
  } catch (e) { console.error("[dashboard.biz]", e instanceof Error ? e.message : e); }
  const maxN = Math.max(1, ...daily.map((x) => x.n));

  const cards = stats && [
    ["Категории", stats.categories], ["Блюд всего", stats.total], ["Опубликовано", stats.published],
    ["Черновики", stats.drafts], ["Скрыто", stats.hidden],
  ] as const;

  return (
    <div className="max-w-4xl">
      {denied && <p role="alert" className="mb-6 rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">У вашей роли нет доступа к этому разделу.</p>}
      <h1 className="h2">Здравствуйте, {user.name}</h1>
      <p className="lead">Единая панель управления CREDO. Разделы со статусом «В разработке» появятся по плану, фиктивных функций в них нет.</p>

      {biz && (
        <>
          <h2 className="mb-3 mt-10 text-lg font-bold">Заказы и заявки</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {([["Заказов всего", biz.orders], ["Новые заказы", biz.fresh], ["Выручка по сохранённым заказам", formatTzs(biz.revenue)], ["Брони кабинок (ждут ответа)", biz.tables], ["Банкеты (ждут ответа)", biz.banquets], ["Садақа (ждут ответа)", biz.sadaqa]] as const).map(([label, n]) => (
              <li key={label} className="adm-card p-4"><p className="text-2xl font-extrabold text-gold">{n}</p><p className="text-sm text-milk/70">{label}</p></li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-milk/45">Выручка считается по всем сохранённым заказам, кроме отменённых. Онлайн-оплаты на сайте нет.</p>
          <h2 className="mb-3 mt-8 text-lg font-bold">Заказы за 14 дней</h2>
          <div className="adm-card p-4" role="img" aria-label="Количество заказов по дням за последние 14 дней">
            <div className="flex h-32 items-end gap-1">
              {daily.map((x) => <div key={x.d} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${x.d}: заказов ${x.n}, ${formatTzs(x.sum)}`}>
                <div className="w-full rounded-t bg-gold" style={{ height: `${(x.n / maxN) * 100}%`, minHeight: x.n ? 4 : 1, opacity: x.n ? 1 : 0.25 }} /></div>)}
            </div>
            <div className="mt-1 flex gap-1 text-[10px] text-milk/45">{daily.map((x, i) => <span key={x.d} className="flex-1 text-center">{i % 2 === 0 ? x.d.slice(0, 2) : ""}</span>)}</div>
          </div>
          <h2 className="mb-3 mt-8 text-lg font-bold">Популярные блюда</h2>
          {top.length ? <ol className="adm-card divide-y divide-milk/10">{top.map((t) => <li key={t.name} className="flex justify-between px-4 py-2.5"><span>{t.name}</span><b className="text-gold">{t.qty}</b></li>)}</ol> : <p className="text-sm text-milk/60">Пока нет заказов: статистика появится после первых заказов.</p>}
        </>
      )}

      <h2 className="mb-3 mt-10 text-lg font-bold">Меню</h2>
      {cards ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {cards.map(([label, n]) => (
            <li key={label} className="adm-card p-4"><p className="text-3xl font-extrabold text-gold">{n}</p><p className="text-sm text-milk/70">{label}</p></li>
          ))}
        </ul>
      ) : <p className="text-milk/60">Не удалось загрузить данные меню.</p>}

      {review.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 text-lg font-bold">Позиции, требующие проверки</h2>
          <p className="mb-3 text-sm text-milk/60">Сохранены как черновики и не видны посетителям, пока вы не проверите данные и не опубликуете.</p>
          <ul className="adm-card divide-y divide-milk/10">
            {review.map((r) => <li key={r.name} className="px-4 py-3">{r.name}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}
