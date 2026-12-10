"use client";

import { useEffect, useRef } from "react";
import { SmartImage } from "@/components/site/SmartImage";
import { AddToCartSlot } from "./AddToCartSlot";
import { formatTzs } from "@/lib/format";
import { compositionLines, type MenuDish } from "@/lib/menu-logic";

export function DishDialog({ dish, onClose }: { dish: MenuDish | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (dish && !el.open) el.showModal();
    if (!dish && el.open) el.close();
    document.body.style.overflow = dish ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [dish]);

  const lines = dish ? compositionLines(dish.composition) : [];
  return (
    <dialog ref={ref} className="dish-dialog" onClose={onClose} aria-label={dish?.name}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      {dish && (
        <div>
          <div className="dish-gallery">
            {(dish.images.length ? dish.images : [null]).map((src, i) => (
              <div key={src ?? "placeholder"}>
                <SmartImage src={src} alt={`${dish.name}, фото ${i + 1}`} sizes="34rem" />
              </div>
            ))}
          </div>
          {dish.images.length > 1 && <p className="px-5 pt-2 text-xs text-milk/50">Листайте, чтобы увидеть все фото ({dish.images.length})</p>}
          <div className="space-y-4 p-5">
            <div>
              <h2 className="text-2xl font-extrabold leading-tight">{dish.name}</h2>
              {dish.name_alt && <p className="text-beige/70">{dish.name_alt}</p>}
            </div>
            <p className="text-2xl font-extrabold text-gold">{formatTzs(dish.price_tzs)}</p>
            {dish.availability === "out_of_stock" && <p className="badge badge-muted">Сейчас нет в наличии</p>}
            {dish.description && <p className="text-milk/80">{dish.description}</p>}
            {lines.length > 0 && (
              <div>
                <h3 className="mb-1 font-bold">Состав</h3>
                <ul className="list-disc space-y-0.5 pl-5 text-milk/80">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 pt-2">
              <AddToCartSlot dish={dish} />
              <button type="button" className="btn btn-ghost ml-auto" onClick={() => ref.current?.close()}>Закрыть</button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
