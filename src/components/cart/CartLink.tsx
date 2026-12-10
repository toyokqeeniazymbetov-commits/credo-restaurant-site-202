"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";

export function CartLink() {
  const { count, enabled, hydrated } = useCart();
  if (!enabled) return null;
  return (
    <Link href="/cart" className="relative grid size-11 place-items-center" aria-label={`Корзина${hydrated && count ? `, позиций: ${count}` : ""}`}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </svg>
      {hydrated && count > 0 && <span className="absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-gold px-1 text-xs font-extrabold text-ink">{count}</span>}
    </Link>
  );
}
