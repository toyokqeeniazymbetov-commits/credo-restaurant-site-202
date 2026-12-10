"use client";

import { useCart } from "@/components/cart/CartProvider";
import type { MenuDish } from "@/lib/menu-logic";

/** Кнопка «В корзину» и выбор количества. Не показывается для недоступных блюд и товаров 18+ (dish.orderable === false). */
export function AddToCartSlot({ dish }: { dish: MenuDish }) {
  const cart = useCart();
  if (!cart.enabled || !dish.orderable) return null;
  const qty = cart.items.find((i) => i.id === dish.id)?.qty ?? 0;
  const item = { id: dish.id, name: dish.name, price: dish.price_tzs };
  if (qty === 0)
    return <button type="button" className="btn btn-gold btn-sm" onClick={() => cart.add(item)}>В корзину</button>;
  return (
    <div className="flex items-center gap-1" role="group" aria-label={`${dish.name}: количество`}>
      <button type="button" className="btn btn-ghost btn-sm !px-3.5 !text-lg" aria-label="Меньше" onClick={() => cart.setQty(dish.id, qty - 1)}>−</button>
      <span className="min-w-8 text-center font-bold" aria-live="polite">{qty}</span>
      <button type="button" className="btn btn-gold btn-sm !px-3.5 !text-lg" aria-label="Больше" onClick={() => cart.add(item)}>+</button>
    </div>
  );
}
