"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/lib/auth/actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-semibold">Email</label>
        <input id="email" name="email" type="email" required autoComplete="username" className="adm-input" />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-semibold">Пароль</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="adm-input" />
      </div>
      {state.error && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn btn-gold w-full disabled:opacity-60">{pending ? "Входим…" : "Войти"}</button>
    </form>
  );
}
