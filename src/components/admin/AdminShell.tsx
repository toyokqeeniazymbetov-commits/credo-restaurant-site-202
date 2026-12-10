"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/auth/actions";
import type { AdminNavGroup } from "@/lib/admin-nav";

interface Props {
  nav: AdminNavGroup[];
  user: { name: string; email: string; role: "owner" | "admin" };
  children: ReactNode;
}

export function AdminShell({ nav, user, children }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <div className="min-h-dvh lg:pl-72">
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between bg-graphite px-4 lg:hidden">
        <button type="button" className="grid size-11 place-items-center" aria-label="Открыть меню" aria-expanded={open}
          aria-controls="admin-sidebar" onClick={() => setOpen(true)}>
          <span className="block h-3.5 w-6 border-y-2 border-milk" style={{ boxShadow: "inset 0 6px 0 -5px var(--color-milk)" }} />
        </button>
        <span className="font-extrabold tracking-[0.18em]">CREDO</span>
        <span className="size-11" aria-hidden="true" />
      </header>

      {open && <button type="button" className="fixed inset-0 z-40 bg-black/60 lg:hidden" aria-label="Закрыть меню" onClick={() => setOpen(false)} />}

      <aside id="admin-sidebar" className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-graphite transition-transform duration-200 lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-14 shrink-0 items-center justify-between px-5">
          <Link href="/admin" className="font-extrabold tracking-[0.18em]">CREDO</Link>
          <button type="button" className="grid size-10 place-items-center text-2xl lg:hidden" aria-label="Закрыть меню" onClick={() => setOpen(false)}>×</button>
        </div>

        <nav aria-label="Разделы админ-панели" className="flex-1 overflow-y-auto px-3 pb-6">
          {nav.map((g) => (
            <div key={g.title} className="mt-5">
              <p className="px-3 pb-1 text-xs font-semibold text-milk/45">{g.title}</p>
              <ul>
                {g.items.map((it) => (
                  <li key={it.href}>
                    <Link href={it.href} aria-current={isActive(it.href) ? "page" : undefined}
                      className={`flex min-h-11 flex-col justify-center rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${isActive(it.href) ? "bg-gold text-ink" : "text-milk/85 hover:bg-milk/10"}`}>
                      <span>{it.label}</span>
                      {it.status === "soon" && <span className={`text-[11px] font-medium ${isActive(it.href) ? "text-ink/70" : "text-milk/45"}`}>В разработке</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-milk/10 p-4 text-sm">
          <p className="truncate font-bold">{user.name}</p>
          <p className="truncate text-milk/55">{user.email}</p>
          <p className="mt-1 text-xs font-semibold text-gold">{user.role === "owner" ? "Владелец" : "Администратор"}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/admin/account" className="btn btn-ghost btn-sm">Пароль</Link>
            <Link href="/" className="btn btn-ghost btn-sm" target="_blank">Сайт</Link>
            <form action={logoutAction}><button type="submit" className="btn btn-ghost btn-sm">Выйти</button></form>
          </div>
        </div>
      </aside>

      <main className="px-4 pb-20 pt-20 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}
