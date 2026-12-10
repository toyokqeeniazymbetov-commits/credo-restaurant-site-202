export const BOOKING_LABEL: Record<string, string> = {
  pending: "Ожидает подтверждения", confirmed: "Подтверждено", rejected: "Отклонено", cancelled: "Отменено", completed: "Завершено", blocked: "Закрыто администратором",
};
export function bookingNext(status: string): string[] {
  if (status === "pending") return ["confirmed", "rejected", "cancelled"];
  if (status === "confirmed") return ["completed", "cancelled"];
  return [];
}
/** Честный текст для клиента: «подтверждено» только после действия ресторана. */
export function bookingClientText(status: string): string {
  switch (status) {
    case "pending": return "Заявка сохранена, но ресторан её ещё не подтвердил. Отправьте её в WhatsApp, ресторан свяжется с вами.";
    case "confirmed": return "Ресторан подтвердил бронирование.";
    case "rejected": return "К сожалению, ресторан не смог принять эту заявку. Свяжитесь с рестораном, чтобы выбрать другое время.";
    case "cancelled": return "Бронирование отменено.";
    case "completed": return "Бронирование завершено.";
    default: return "";
  }
}
export const shortId = (id: string) => id.replace(/-/g, "").slice(0, 8).toUpperCase();
