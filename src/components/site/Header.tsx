"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CartLink } from "@/components/cart/CartLink";
import { Logo } from "./Logo";
import type { NavItem } from "@/lib/nav";

interface Props { nav: NavItem[]; name: string; logoUrl: string | null; phone: string | null; phoneHref: string | null }

export function Header({ nav, name, logoUrl, phone, phoneHref }: Props) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${scrolled || open ? "bg-ink/90 backdrop-blur-md" : "bg-transparent"}`}>
      <div className="container-x flex h-16 items-center justify-between">
        <Link href="/" aria-label={name} onClick={() => setOpen(false)}><Logo name={name} logoUrl={logoUrl} /></Link>

        <nav className="hidden items-center gap-7 text-sm font-semibold lg:flex" aria-label="Основная навигация">
          {nav.map((n) => <Link key={n.href} href={n.href} className="text-milk/80 transition-colors hover:text-gold">{n.label}</Link>)}
        </nav>

        <div className="flex items-center gap-1 sm:gap-3">
          <CartLink />
          {phone && phoneHref && <a href={phoneHref} className="btn btn-ghost hidden !min-h-10 !px-5 text-sm lg:inline-flex">{phone}</a>}
          <button type="button" className="grid size-11 place-items-center lg:hidden" aria-expanded={open}
            aria-controls="mobile-menu" aria-label={open ? "Закрыть меню" : "Открыть меню"} onClick={() => setOpen((v) => !v)}>
            <span className="relative block h-3.5 w-6">
              <span className={`absolute left-0 h-0.5 w-6 bg-milk transition-all ${open ? "top-1.5 rotate-45" : "top-0"}`} />
              <span className={`absolute left-0 h-0.5 w-6 bg-milk transition-all ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
            </span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav id="mobile-menu" aria-label="Мобильная навигация"
            className="fixed inset-x-0 top-16 bottom-0 overflow-y-auto bg-ink px-6 pb-10 pt-6 lg:hidden"
            initial={reduce ? false : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }} transition={{ duration: 0.22 }}>
            <ul>
              {nav.map((n) => (
                <li key={n.href} className="border-b border-milk/10">
                  <Link href={n.href} onClick={() => setOpen(false)} className="block py-4 text-2xl font-bold">{n.label}</Link>
                </li>
              ))}
            </ul>
            {phone && phoneHref && <a href={phoneHref} className="btn btn-gold mt-8 w-full">{phone}</a>}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
