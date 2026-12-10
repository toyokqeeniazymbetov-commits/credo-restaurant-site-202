import { Flash } from "@/components/admin/Flash";
import { requirePermission } from "@/lib/auth/guard";
import { sendTelegramTestAction } from "@/lib/admin/venue-actions";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";
const EVENTS: Record<string, string> = { order: "Новый заказ", order_cancelled: "Заказ отменён", table_booking: "Бронирование кабинки", table_booking_cancelled: "Бронирование отменено", banquet: "Заявка на банкет", sadaqa: "Заявка на садақа", event_cancelled: "Заявка отменена", test: "Проверка" };

export default async function TelegramPage({ searchParams }: { searchParams: Promise<{ m?: string; e?: string }> }) {
  await requirePermission("content.manage");
  const sp = await searchParams;
  const ready = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
  const log = await query<{ event_type: string; status: string; error: string | null; created_at: Date }>("SELECT event_type, status, error, created_at FROM notification_log ORDER BY created_at DESC LIMIT 20");
  return (
    <div className="max-w-2xl">
      <h1 className="h2 mb-2">Telegram-уведомления</h1>
      <p className="lead mb-6">Бот присылает сообщение администрации о новых заказах, заявках на банкет и садақа, бронированиях и отменах.</p>
      <Flash m={sp.m} e={sp.e} />
      <div className="adm-card p-5">
        <p>Статус: <b className={ready ? "text-gold" : "text-red-200"}>{ready ? "переменные заданы" : "не настроено"}</b></p>
        {!ready && <p className="mt-2 text-sm text-milk/65">Добавьте <code>TELEGRAM_BOT_TOKEN</code> и <code>TELEGRAM_CHAT_ID</code> в переменные окружения Vercel (Settings → Environment Variables) и сделайте повторный деплой. Токен хранится только на сервере и здесь не показывается. Инструкция в README.</p>}
        <form action={sendTelegramTestAction} className="mt-4"><button type="submit" className="btn btn-gold btn-sm">Отправить тестовое сообщение</button></form>
      </div>
      <h2 className="mb-2 mt-8 text-lg font-bold">Последние отправки</h2>
      {log.length ? <ul className="adm-card divide-y divide-milk/10">{log.map((l, i) => (
        <li key={i} className="flex flex-wrap justify-between gap-2 px-4 py-2 text-sm"><span>{EVENTS[l.event_type] ?? l.event_type}</span>
          <span className={l.status === "sent" ? "text-beige" : "text-red-200"}>{l.status === "sent" ? "отправлено" : l.status === "skipped" ? "пропущено (не настроено)" : `ошибка${l.error ? `: ${l.error}` : ""}`} · {new Date(l.created_at).toLocaleString("ru-RU", { timeZone: "Asia/Almaty" })}</span></li>))}</ul> : <p className="text-sm text-milk/60">Отправок пока не было.</p>}
    </div>
  );
}
