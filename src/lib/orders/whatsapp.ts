export interface WaOrder {
  orderNumber: string; name: string; phone: string; service: "delivery" | "pickup" | "dine_in";
  address?: string | null; floor?: string | null; zone?: string | null; comment?: string | null;
  items: { name: string; qty: number; unit: number; line: number }[]; total: number;
}
const money = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₸`;
const SERVICE = { delivery: "Доставка", pickup: "Самовывоз", dine_in: "В ресторане" } as const;

/** Сообщение строится из СОХРАНЁННОГО заказа (названия и цены на момент оформления). */
export function buildWhatsappMessage(o: WaOrder): string {
  const L: string[] = [`Здравствуйте! Заказ ${o.orderNumber} с сайта CREDO`, "Статус: ожидает подтверждения рестораном", "",
    `Имя: ${o.name}`, `Телефон: ${o.phone}`, `Способ получения: ${SERVICE[o.service]}`];
  if (o.service === "delivery" && o.address) L.push(`Адрес: ${o.address}`);
  if (o.service === "dine_in") {
    if (o.floor) L.push(`Этаж: ${o.floor}`);
    if (o.zone) L.push(`Зона / кабинка: ${o.zone}`);
  }
  L.push("", "Заказ:");
  o.items.forEach((it, i) => L.push(`${i + 1}. ${it.name} × ${it.qty} = ${money(it.line)} (${money(it.unit)} за шт.)`));
  L.push("", `Итого: ${money(o.total)}`);
  if (o.comment) L.push("", `Комментарий: ${o.comment}`);
  return L.join("\n");
}
