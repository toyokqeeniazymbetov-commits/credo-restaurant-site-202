import type { ReactNode } from "react";

export function Field({ label, error, hint, children, className = "" }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="adm-label">{label}
        <span className="mt-1 block font-normal">{children}</span>
      </label>
      {hint && !error && <p className="mt-1 text-xs text-milk/50">{hint}</p>}
      {error && <p role="alert" className="adm-err">{error}</p>}
    </div>
  );
}
