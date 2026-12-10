export function formatTzs(value: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₸`;
}
