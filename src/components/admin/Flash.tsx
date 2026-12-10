import { flashMessage } from "@/lib/admin/flash";

export function Flash({ m, n, s, e }: { m?: string; n?: string; s?: string; e?: string }) {
  const f = e ? ([e.slice(0, 200), false] as [string, boolean]) : flashMessage(m, n, s);
  if (!f) return null;
  return (
    <p role={f[1] ? "status" : "alert"} className={`mb-6 rounded-lg border px-4 py-3 text-sm ${f[1] ? "border-gold/50 bg-gold/10 text-beige" : "border-red-400/40 bg-red-500/10 text-red-200"}`}>
      {f[0]}
    </p>
  );
}
