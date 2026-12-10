/** Защита от open redirect: после входа можно вернуться только на внутренний путь /admin... */
export function safeNext(next: string | null | undefined): string {
  if (!next || next.length > 200) return "/admin";
  if (!/^\/admin(\/[A-Za-z0-9_\-]+)*\/?$/.test(next)) return "/admin";
  return next;
}
