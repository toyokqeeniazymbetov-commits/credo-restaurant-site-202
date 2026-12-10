import type { Metadata } from "next";
import { CartView } from "@/components/cart/CartView";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Корзина — CREDO RESTAURANT", robots: { index: false } };

export default async function CartPage() {
  const s = await getSettings();
  return (
    <div className="container-x pb-24 pt-28">
      <h1 className="h2 mb-8">Корзина</h1>
      <CartView flags={{ restaurantOpen: s.restaurantOpen, deliveryEnabled: s.deliveryEnabled, pickupEnabled: s.pickupEnabled }} />
    </div>
  );
}
