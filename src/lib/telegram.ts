import { query } from "@/lib/db";

async function log(eventType: string, status: "sent" | "failed" | "skipped", error: string | null, ref?: { type: string; id: string }) {
  try {
    await query("INSERT INTO notification_log (event_type, ref_type, ref_id, status, error) VALUES ($1,$2,$3,$4,$5)", [eventType, ref?.type ?? null, ref?.id ?? null, status, error]);
  } catch (e) { console.error("[telegram.log]", e instanceof Error ? e.message : e); }
}

/** Серверная отправка в Telegram. Токен и chat id берутся только из переменных окружения и никогда не логируются. Не бросает исключений. */
export async function notify(eventType: string, text: string, ref?: { type: string; id: string }): Promise<{ ok: boolean; skipped?: boolean }> {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) { await log(eventType, "skipped", "Telegram не настроен", ref); return { ok: false, skipped: true }; }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal,
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }),
    });
    if (!res.ok) { await log(eventType, "failed", `HTTP ${res.status}`, ref); return { ok: false }; }
    await log(eventType, "sent", null, ref);
    return { ok: true };
  } catch (e) {
    await log(eventType, "failed", e instanceof Error && e.name === "AbortError" ? "Таймаут" : "Ошибка сети", ref);
    return { ok: false };
  } finally { clearTimeout(timer); }
}
