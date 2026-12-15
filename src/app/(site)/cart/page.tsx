import type { Metadata } from "next";
import { CartView } from "@/components/cart/CartView";
import { getSettings } from "@/lib/queries";
import { getBookableZones } from "@/lib/bookings/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Корзина — CREDO RESTAURANT", robots: { index: false } };

export default async function CartPage() {
  const [s, zones] = await Promise.all([getSettings(), getBookableZones().catch(() => [])]);
  const booths = zones.flatMap((z) => z.booths.map((b) => ({ id: b.id, name: b.number ? b.name + " (№" + b.number + ")" : b.name, entry_fee_tzs: b.entry_fee_tzs })));
  return (
    <div className="container-x pb-24 pt-28">
      <h1 className="h2 mb-8">Корзина</h1>
      <CartView flags={{ restaurantOpen: s.restaurantOpen, deliveryEnabled: s.deliveryEnabled, pickupEnabled: s.pickupEnabled }} booths={booths} />
    </div>
  );
}
