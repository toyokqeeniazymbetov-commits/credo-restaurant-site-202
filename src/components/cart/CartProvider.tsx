"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { addItem, applyQuote, cartCount, cartTotal, removeItem, sanitizeCart, setQty, type CartItem } from "@/lib/cart-logic";

const KEY = "credo_cart_v1";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Ctx {
  enabled: boolean; hydrated: boolean; items: CartItem[]; count: number; total: number; idempotencyKey: string;
  add: (d: { id: string; name: string; price: number }) => void; setQty: (id: string, q: number) => void;
  remove: (id: string) => void; clear: () => void;
  sync: (quote: Parameters<typeof applyQuote>[1]) => ReturnType<typeof applyQuote>;
}
const noop = () => {};
const Default: Ctx = { enabled: false, hydrated: true, items: [], count: 0, total: 0, idempotencyKey: "", add: noop, setQty: noop, remove: noop, clear: noop, sync: (q) => applyQuote([], q) };
const CartContext = createContext<Ctx>(Default);
export const useCart = () => useContext(CartContext);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [key, setKey] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { items?: unknown; key?: unknown } | null;
      setItems(sanitizeCart(saved?.items));
      setKey(typeof saved?.key === "string" && UUID_RE.test(saved.key) ? saved.key : crypto.randomUUID());
    } catch { setKey(crypto.randomUUID()); }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(KEY, JSON.stringify({ items, key })); } catch { /* память браузера недоступна */ }
  }, [items, key, hydrated]);

  // Корзина синхронизируется между вкладками
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue) return;
      try { setItems(sanitizeCart((JSON.parse(e.newValue) as { items?: unknown }).items)); } catch { /* ignore */ }
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);

  const add = useCallback((d: { id: string; name: string; price: number }) => setItems((x) => addItem(x, d)), []);
  const setQ = useCallback((id: string, q: number) => setItems((x) => setQty(x, id, q)), []);
  const remove = useCallback((id: string) => setItems((x) => removeItem(x, id)), []);
  // После успешного заказа корзина очищается и получает НОВЫЙ ключ повторной отправки
  const clear = useCallback(() => { setItems([]); setKey(crypto.randomUUID()); }, []);
  const sync = useCallback((quote: Parameters<typeof applyQuote>[1]) => {
    const r = applyQuote(items, quote);
    setItems(r.items);
    return r;
  }, [items]);

  const value = useMemo<Ctx>(() => ({
    enabled: true, hydrated, items, count: cartCount(items), total: cartTotal(items), idempotencyKey: key, add, setQty: setQ, remove, clear, sync,
  }), [hydrated, items, key, add, setQ, remove, clear, sync]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
