"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "./CartProvider";
import { formatTzs } from "@/lib/format";
import { placeOrderAction, quoteCartAction } from "@/lib/orders/actions";

interface Flags { restaurantOpen: boolean; deliveryEnabled: boolean; pickupEnabled: boolean }
interface BoothOption { id: string; name: string; entry_fee_tzs: number }
const CONTACT_KEY = "credo_contact_v1";
type Service = "delivery" | "pickup" | "dine_in";

export function CartView({ flags, booths }: { flags: Flags; booths: BoothOption[] }) {
  const cart = useCart();
  const router = useRouter();
  const [blocked, setBlocked] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const first = flags.deliveryEnabled ? "delivery" : flags.pickupEnabled ? "pickup" : "dine_in";
  const [service, setService] = useState<Service>(first);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [dineInPlace, setDineInPlace] = useState("first_floor");
  const selectedBooth = booths.find((b) => dineInPlace === "booth:" + b.id);

  useEffect(() => {
    try {
      const c = JSON.parse(localStorage.getItem(CONTACT_KEY) ?? "null") as { name?: string; phone?: string } | null;
      if (c?.name) setName(c.name);
      if (c?.phone) setPhone(c.phone);
    } catch { /* ignore */ }
  }, []);

  // Актуализируем цены и доступность по данным сервера
  const ids = cart.items.map((i) => `${i.id}:${i.qty}`).join(",");
  useEffect(() => {
    if (!cart.hydrated || !cart.items.length) { setBlocked([]); return; }
    let live = true;
    void quoteCartAction(cart.items.map((i) => ({ id: i.id, qty: i.qty }))).then((q) => {
      if (!live || !q.length) return;
      const r = cart.sync(q);
      setBlocked(r.blocked);
      setNotice(r.priceChanged.length ? `Цены обновились: ${r.priceChanged.join(", ")}.` : null);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.hydrated, ids.split(",").map((x) => x.split(":")[0]).join(",")]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending.current) return; // защита от двойного нажатия
    sending.current = true; setPending(true); setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await placeOrderAction({
      items: cart.items.map((i) => ({ id: i.id, qty: i.qty })), service,
      name: fd.get("name"), phone: fd.get("phone"), address: fd.get("address"), floor: fd.get("floor"), zone: fd.get("zone"),
      comment: fd.get("comment"), website: fd.get("website"), idempotencyKey: cart.idempotencyKey,
    });
    if (res.ok) {
      try { localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: String(fd.get("name") ?? ""), phone: String(fd.get("phone") ?? "") })); } catch { /* ignore */ }
      cart.clear();
      router.push(`/order/${res.id}`);
      return;
    }
    setError(res.error); setPending(false); sending.current = false;
  }

  if (!cart.hydrated) return <p className="py-16 text-center text-milk/60">Загружаем корзину…</p>;
  if (!cart.items.length)
    return (
      <div className="py-16 text-center">
        <p className="text-xl font-bold">Корзина пуста</p>
        <Link href="/menu" className="btn btn-gold mt-6">Перейти в меню</Link>
      </div>
    );

  const hasBlocked = blocked.length > 0;
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_24rem]">
      <section aria-label="Позиции корзины">
        {notice && <p role="status" className="mb-4 rounded-lg border border-gold/50 bg-gold/10 px-4 py-3 text-sm text-beige">{notice}</p>}
        {hasBlocked && <p role="alert" className="mb-4 rounded-lg border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">Некоторые позиции сейчас нельзя заказать. Удалите их, чтобы продолжить.</p>}
        <ul className="space-y-3">
          {cart.items.map((it) => {
            const bad = blocked.includes(it.id);
            return (
              <li key={it.id} className={`adm-card p-4 ${bad ? "border-red-400/50" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <p className="font-bold leading-snug">{it.name || "Позиция"}</p>
                  <button type="button" className="text-sm text-milk/60 underline underline-offset-4" onClick={() => cart.remove(it.id)}>Удалить</button>
                </div>
                {bad && <p className="mt-1 text-sm text-red-200">Недоступно для заказа</p>}
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex items-center gap-1" role="group" aria-label={`${it.name}: количество`}>
                    <button type="button" className="btn btn-ghost btn-sm !px-4 !text-lg" aria-label="Меньше" onClick={() => cart.setQty(it.id, it.qty - 1)}>−</button>
                    <span className="min-w-10 text-center text-lg font-bold">{it.qty}</span>
                    <button type="button" className="btn btn-ghost btn-sm !px-4 !text-lg" aria-label="Больше" onClick={() => cart.setQty(it.id, it.qty + 1)}>+</button>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-milk/55">{formatTzs(it.price)} × {it.qty}</p>
                    <p className="text-lg font-extrabold text-gold">{formatTzs(it.price * it.qty)}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 flex items-baseline justify-between text-xl font-extrabold"><span>Итого</span><span className="text-gold">{formatTzs(cart.total)}</span></p>
        <p className="mt-1 text-xs text-milk/50">Окончательную сумму и цены проверяет сервер при оформлении. Условия доставки подтверждает ресторан.</p>
      </section>

      <form onSubmit={submit} className="adm-card h-fit space-y-4 p-5" aria-label="Оформление заказа">
        <h2 className="text-lg font-bold">Оформление</h2>
        {!flags.restaurantOpen && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">Ресторан временно закрыт: заказы через сайт не принимаются.</p>}
        <fieldset>
          <legend className="adm-label">Как получить заказ</legend>
          <div className="grid gap-2">
            {([["delivery", "Доставка", flags.deliveryEnabled], ["pickup", "Самовывоз", flags.pickupEnabled], ["dine_in", "В ресторане", true]] as const).map(([v, label, on]) => (
              <label key={v} className={`flex min-h-12 items-center gap-3 rounded-xl border px-4 ${service === v ? "border-gold bg-gold/10" : "border-milk/20"} ${on ? "" : "opacity-40"}`}>
                <input type="radio" name="service" value={v} checked={service === v} disabled={!on} onChange={() => setService(v)} className="adm-check" />{label}{!on && " (отключено)"}
              </label>
            ))}
          </div>
        </fieldset>
        <div><label className="adm-label" htmlFor="c-name">Имя *</label><input id="c-name" name="name" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="adm-input" /></div>
        <div><label className="adm-label" htmlFor="c-phone">Телефон *</label><input id="c-phone" name="phone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="+7 777 123 45 67" value={phone} onChange={(e) => setPhone(e.target.value)} className="adm-input" /></div>
        {service === "delivery" && <div><label className="adm-label" htmlFor="c-addr">Адрес доставки *</label><input id="c-addr" name="address" required maxLength={250} autoComplete="street-address" className="adm-input" /></div>}
        {service === "dine_in" && (
        <div className="space-y-3">
          <div>
            <label className="adm-label" htmlFor="c-place">Где вы будете находиться?</label>
            <select id="c-place" value={dineInPlace} onChange={(e) => setDineInPlace(e.target.value)} className="adm-input">
              <option value="first_floor">Первый этаж</option>
              {booths.map((b) => (
                <option key={b.id} value={"booth:" + b.id}>{b.name}</option>
              ))}
              <option value="balcony">Балкон</option>
            </select>
          </div>
          {selectedBooth && (
            <p className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-3 text-sm text-beige">
              Вход в кабинку — {formatTzs(selectedBooth.entry_fee_tzs)}. Оплачивается отдельно.
            </p>
          )}
          <input type="hidden" name="floor" value={selectedBooth ? "Кабинка" : dineInPlace === "balcony" ? "Балкон" : "Первый этаж"} />
          <input type="hidden" name="zone" value={selectedBooth?.name ?? ""} />
        </div>
      )}
      <div><label className="adm-label" htmlFor="c-comment">Комментарий</label><textarea id="c-comment" name="comment" maxLength={500} className="adm-input" /></div>
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
        {error && <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
        <button type="submit" disabled={pending || hasBlocked || !flags.restaurantOpen} className="btn btn-gold w-full disabled:opacity-50">
          {pending ? "Сохраняем заказ…" : `Оформить заказ · ${formatTzs(cart.total)}`}
        </button>
        <p className="text-xs text-milk/50">После оформления заказ сохраняется на сайте, а затем вы отправите его ресторану в WhatsApp. Оплата на сайте не производится.</p>
      </form>
    </div>
  );
}
