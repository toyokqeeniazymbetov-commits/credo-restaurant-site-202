import type { ReactNode } from "react";
import { Flash } from "@/components/admin/Flash";

/** Общая оболочка страницы настроек: заголовок, сообщение об успехе/ошибке, содержимое. */
export function SettingsPage({ title, intro, sp, children }: { title: string; intro?: string; sp: { m?: string; e?: string }; children: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h1 className="h2 mb-2">{title}</h1>
      {intro && <p className="lead mb-6">{intro}</p>}
      <Flash m={sp.m} e={sp.e} />
      {children}
    </div>
  );
}

export function Input({ label, name, defaultValue, hint, type = "text", maxLength, textarea, placeholder }: { label: string; name: string; defaultValue?: string | null; hint?: string; type?: string; maxLength?: number; textarea?: boolean; placeholder?: string }) {
  return (
    <div>
      <label className="adm-label" htmlFor={name}>{label}</label>
      {textarea
        ? <textarea id={name} name={name} defaultValue={defaultValue ?? ""} maxLength={maxLength} placeholder={placeholder} className="adm-input" />
        : <input id={name} name={name} type={type} defaultValue={defaultValue ?? ""} maxLength={maxLength} placeholder={placeholder} className="adm-input" />}
      {hint && <p className="mt-1 text-xs text-milk/50">{hint}</p>}
    </div>
  );
}
