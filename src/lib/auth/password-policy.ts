const COMMON = ["password1234", "123456789012", "qwertyuiop12", "qwerty123456", "administrator", "credo1234567", "credorestaurant", "111111111111"];

/** Возвращает текст ошибки или null, если пароль подходит. */
export function validatePassword(password: string, ctx: { email?: string } = {}): string | null {
  if (password.length < 12) return "Пароль должен быть не короче 12 символов.";
  if (new TextEncoder().encode(password).length > 72) return "Пароль слишком длинный (максимум 72 байта).";
  if (new Set(password).size < 5) return "Пароль слишком простой: слишком много повторяющихся символов.";
  const lower = password.toLowerCase();
  if (COMMON.includes(lower)) return "Этот пароль слишком распространённый.";
  const local = ctx.email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) return "Пароль не должен содержать часть email.";
  return null;
}
