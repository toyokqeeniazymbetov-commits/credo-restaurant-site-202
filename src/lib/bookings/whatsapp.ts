const money = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₸`;

export function buildTableMessage(o: { code: string; name: string; phone: string; zone: string; booth: string | null; when: string; guests: number; comment?: string | null }): string {
  const L = [`Здравствуйте! Заявка на бронирование ${o.code} с сайта CREDO`, "Статус: ожидает подтверждения рестораном", "",
    `Имя: ${o.name}`, `Телефон: ${o.phone}`, `Где: ${o.zone}${o.booth ? `, ${o.booth}` : ""}`, `Когда: ${o.when}`, `Гостей: ${o.guests}`];
  if (o.comment) L.push("", `Комментарий: ${o.comment}`);
  return L.join("\n");
}

export function buildEventMessage(o: { code: string; kind: "banquet" | "sadaqa"; name: string; phone: string; packageName: string; pricePerPerson: number; when: string; guests: number; total: number; eventType?: string | null; comment?: string | null }): string {
  const L = [`Здравствуйте! Заявка на ${o.kind === "banquet" ? "банкет" : "садақа"} ${o.code} с сайта CREDO`, "Статус: ожидает подтверждения рестораном", "",
    `Имя: ${o.name}`, `Телефон: ${o.phone}`, `Предложение: ${o.packageName} (${money(o.pricePerPerson)} на человека)`, `Когда: ${o.when}`, `Гостей: ${o.guests}`,
    `Предварительная сумма: ${money(o.total)}`];
  if (o.eventType) L.push(`Тип мероприятия: ${o.eventType}`);
  if (o.comment) L.push("", `Комментарий: ${o.comment}`);
  return L.join("\n");
}
