"use client";

import { useActionState } from "react";
import { changePasswordAction, type PasswordState } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePasswordAction, {});
  return (
    <form action={action} className="adm-card max-w-md space-y-4 p-5">
      <input name="current" type="password" required autoComplete="current-password" placeholder="Текущий пароль" aria-label="Текущий пароль" className="adm-input" />
      <input name="next" type="password" required minLength={12} autoComplete="new-password" placeholder="Новый пароль (от 12 символов)" aria-label="Новый пароль" className="adm-input" />
      <input name="repeat" type="password" required minLength={12} autoComplete="new-password" placeholder="Повторите новый пароль" aria-label="Повтор нового пароля" className="adm-input" />
      {state.error && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{state.error}</p>}
      {state.ok && <p role="status" className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm text-beige">{state.ok}</p>}
      <button type="submit" disabled={pending} className="btn btn-gold w-full disabled:opacity-60">{pending ? "Сохраняем…" : "Сменить пароль"}</button>
    </form>
  );
}
