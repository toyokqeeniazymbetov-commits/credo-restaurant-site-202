export const STATUSES = ["new", "awaiting_confirmation", "accepted", "preparing", "ready", "handed_over", "delivering", "completed", "cancelled"] as const;
export type OrderStatus = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: "Новый", awaiting_confirmation: "Ожидает подтверждения", accepted: "Принят", preparing: "Готовится", ready: "Готов",
  handed_over: "Передан клиенту", delivering: "Доставляется", completed: "Завершён", cancelled: "Отменён",
};
export const SERVICE_LABEL = { delivery: "Доставка", pickup: "Самовывоз", dine_in: "В ресторане" } as const;
export const isFinal = (s: string) => s === "completed" || s === "cancelled";

export function allowedNext(status: string, service: string): OrderStatus[] {
  switch (status) {
    case "new": return ["awaiting_confirmation", "accepted", "cancelled"];
    case "awaiting_confirmation": return ["accepted", "cancelled"];
    case "accepted": return ["preparing", "cancelled"];
    case "preparing": return ["ready", "cancelled"];
    case "ready": return [service === "delivery" ? "delivering" : "handed_over", "cancelled"];
    case "handed_over": return ["completed"];
    case "delivering": return ["completed", "cancelled"];
    default: return [];
  }
}

/** Честный текст для клиента: «принят» показывается только после того, как ресторан сам сменил статус. */
export function clientStatusText(status: string, whatsappOpened: boolean): string {
  switch (status) {
    case "awaiting_confirmation": case "new":
      return whatsappOpened
        ? "Заказ сохранён. Вы открывали WhatsApp, но подтверждения от ресторана пока нет. Ресторан свяжется с вами."
        : "Заказ сохранён, но ресторан его ещё не подтвердил. Нажмите кнопку WhatsApp и отправьте сообщение ресторану.";
    case "accepted": return "Ресторан принял заказ.";
    case "preparing": return "Заказ готовится.";
    case "ready": return "Заказ готов.";
    case "delivering": return "Заказ в пути.";
    case "handed_over": return "Заказ передан вам.";
    case "completed": return "Заказ завершён.";
    case "cancelled": return "Заказ отменён.";
    default: return "";
  }
}
