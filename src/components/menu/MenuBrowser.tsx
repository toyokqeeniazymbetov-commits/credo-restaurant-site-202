"use client";

import { useEffect, useMemo, useState } from "react";
import { SmartImage } from "@/components/site/SmartImage";
import { DishCard } from "./DishCard";
import { DishDialog } from "./DishDialog";
import { buildSections, countDishes, type MenuCategory, type MenuDish } from "@/lib/menu-logic";

interface Props { categories: MenuCategory[]; dishes: MenuDish[]; initialOpenId?: string; hideSearch?: boolean }

export function MenuBrowser({ categories, dishes, initialOpenId, hideSearch }: Props) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState<MenuDish | null>(() => dishes.find((d) => d.id === initialOpenId) ?? null);
  const sections = useMemo(() => buildSections(categories, dishes, query), [categories, dishes, query]);
  const found = countDishes(sections);
  const searching = query.trim().length > 0;

  // Подсветка текущего раздела при прокрутке
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>("[data-menu-section]");
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive((visible.target as HTMLElement).dataset.menuSection ?? null);
      },
      { rootMargin: "-140px 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [sections]);

  useEffect(() => {
    if (!active) return;
    document.querySelector(`[data-chip="${CSS.escape(active)}"]`)?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [active]);

  return (
    <>
      {!hideSearch && <div className="mb-6">
        <label htmlFor="menu-search" className="sr-only">Поиск блюд</label>
        <input id="menu-search" type="search" className="menu-search" placeholder="Найти блюдо" autoComplete="off"
          value={query} onChange={(e) => setQuery(e.target.value)} />
        <p className="mt-2 min-h-5 text-sm text-milk/60" aria-live="polite">
          {searching ? (found ? `Найдено блюд: ${found}` : "") : ""}
        </p>
      </div>}

      {sections.length > 0 && (
        <div className="menu-chips -mx-5 px-5">
          <nav aria-label="Категории меню">
            <ul>
              {sections.map((s) => (
                <li key={s.category.id}>
                  <a href={`#${s.category.slug}`} data-chip={s.category.slug} className="chip"
                    aria-current={active === s.category.slug ? "true" : undefined}>{s.category.name}</a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}

      {sections.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-xl font-bold">{searching ? "Ничего не найдено" : "Меню скоро появится"}</p>
          {searching && (
            <>
              <p className="mt-2 text-milk/60">Попробуйте изменить запрос.</p>
              <button type="button" className="btn btn-ghost mt-6" onClick={() => setQuery("")}>Сбросить поиск</button>
            </>
          )}
        </div>
      ) : (
        sections.map((s) => (
          <section key={s.category.id} id={s.category.slug} data-menu-section={s.category.slug} className="menu-section">
            {s.category.cover_url && <div className="relative mb-4 aspect-[3/1] overflow-hidden rounded-2xl"><SmartImage src={s.category.cover_url} alt={s.category.name} sizes="(min-width:1024px) 72rem, 100vw" /></div>}
            <h2 className="h2 mb-2">{s.category.name}</h2>
            {s.category.name_alt && <p className="text-beige/70">{s.category.name_alt}</p>}
            {s.category.description && <p className="mb-2 max-w-2xl text-milk/70">{s.category.description}</p>}
            {s.dishes.length > 0 && (
              <ul className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {s.dishes.map((d) => <DishCard key={d.id} dish={d} onOpen={setOpen} />)}
              </ul>
            )}
            {s.children.map((ch) => (
              <div key={ch.category.id} className="mt-8">
                <h3 className="text-xl font-bold">{ch.category.name}</h3>
                <ul className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {ch.dishes.map((d) => <DishCard key={d.id} dish={d} onOpen={setOpen} />)}
                </ul>
              </div>
            ))}
          </section>
        ))
      )}
      <DishDialog dish={open} onClose={() => setOpen(null)} />
    </>
  );
}
