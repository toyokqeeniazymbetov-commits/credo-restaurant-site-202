import { SmartImage } from "@/components/site/SmartImage";
import { AddToCartSlot } from "./AddToCartSlot";
import { formatTzs } from "@/lib/format";
import { compositionLines, type MenuDish } from "@/lib/menu-logic";

export function DishCard({ dish, onOpen }: { dish: MenuDish; onOpen: (d: MenuDish) => void }) {
  const out = dish.availability === "out_of_stock";
  const snippet = compositionLines(dish.composition).join(", ") || dish.description;
  return (
    <li className={`menu-card ${out ? "is-out" : ""}`}>
      <button type="button" className="menu-card-main" onClick={() => onOpen(dish)} aria-label={`${dish.name}: подробнее`}>
        <span className="menu-card-thumb">
          <SmartImage src={dish.images[0] ?? null} alt="" sizes="88px" label="C" />
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            {dish.is_popular && <span className="badge badge-gold">Хит</span>}
            {dish.is_new && <span className="badge badge-gold">Новинка</span>}
            {out && <span className="badge badge-muted">Нет в наличии</span>}
          </span>
          <span className="menu-card-name font-bold leading-snug transition-colors">{dish.name}</span>
          {dish.name_alt && <span className="text-sm text-beige/70">{dish.name_alt}</span>}
          {snippet && <span className="line-clamp-2 text-sm text-milk/60">{snippet}</span>}
        </span>
      </button>
      <div className="menu-card-foot">
        <span className="text-lg font-extrabold text-gold">{formatTzs(dish.price_tzs)}</span>
        <AddToCartSlot dish={dish} />
      </div>
    </li>
  );
}
