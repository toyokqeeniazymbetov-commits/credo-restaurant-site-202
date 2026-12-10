// Тексты уведомлений администрации в Telegram (чистая логика).
const money = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₸`;
const SERVICE = { delivery: "Доставка", pickup: "Самовывоз", dine_in: "В ресторане" } as const;

export function orderText(o: { orderNumber: string; name: string; phone: string; service: keyof typeof SERVICE; address?: string | null; floor?: string | null; zone?: string | null; comment?: string | null; items: { name: string; qty: number }[]; total: number }, kind: "new" | "cancelled" = "new"): string {
  const L = [kind === "new" ? `🆕 Новый заказ ${o.orderNumber}` : `❌ Заказ ${o.orderNumber} отменён`, `Клиент: ${o.name}`, `Телефон: ${o.phone}`, `Получение: ${SERVICE[o.service]}`];
  if (o.address) L.push(`Адрес: ${o.address}`);
  if (o.floor || o.zone) L.push(`Место: ${[o.floor, o.zone].filter(Boolean).join(", ")}`);
  L.push("Блюда: " + o.items.map((i) => `${i.name} × ${i.qty}`).join("; "), `Сумма: ${money(o.total)}`);
  if (o.comment) L.push(`Комментарий: ${o.comment}`);
  return L.join("\n");
}

export function tableBookingText(o: { code: string; name: string; phone: string; zone: string; booth?: string | null; when: string; guests: number; comment?: string | null }, kind: "new" | "cancelled" = "new"): string {
  const L = [kind === "new" ? `🆕 Бронирование ${o.code}` : `❌ Бронирование ${o.code} отменено`, `Клиент: ${o.name}`, `Телефон: ${o.phone}`, `Где: ${o.zone}${o.booth ? `, ${o.booth}` : ""}`, `Когда: ${o.when}`, `Гостей: ${o.guests}`];
  if (o.comment) L.push(`Комментарий: ${o.comment}`);
  return L.join("\n");
}

export function eventText(o: { code: string; kind: "banquet" | "sadaqa"; name: string; phone: string; packageName: string; when: string; guests: number; total: number; comment?: string | null }, kind: "new" | "cancelled" = "new"): string {
  const what = o.kind === "banquet" ? "банкет" : "садақа";
  const L = [kind === "new" ? `🆕 Заявка на ${what} ${o.code}` : `❌ Заявка на ${what} ${o.code} отменена`, `Клиент: ${o.name}`, `Телефон: ${o.phone}`, `Предложение: ${o.packageName}`, `Когда: ${o.when}`, `Гостей: ${o.guests}`, `Предварительная сумма: ${money(o.total)}`];
  if (o.comment) L.push(`Комментарий: ${o.comment}`);
  return L.join("\n");
}
