import { redirect } from "next/navigation";
import { LoginForm } from "./LoginForm";
import { safeNext } from "@/lib/auth/redirect";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/admin");
  const { next } = await searchParams;
  const safe = next ? safeNext(next) : undefined;
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <div className="w-full max-w-sm">
        <p className="text-center text-3xl font-extrabold tracking-[0.2em] text-gold">CREDO</p>
        <h1 className="mb-6 mt-2 text-center text-lg font-semibold text-milk/70">Вход в админ-панель</h1>
        <div className="adm-card p-6"><LoginForm next={safe} /></div>
        <p className="mt-4 text-center text-xs text-milk/40">Доступ только для сотрудников ресторана</p>
      </div>
    </main>
  );
}
