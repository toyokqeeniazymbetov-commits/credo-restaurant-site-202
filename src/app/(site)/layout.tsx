import { CartProvider } from "@/components/cart/CartProvider";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { telHref } from "@/lib/contact";
import { buildNav } from "@/lib/nav";
import { getPackages, getRecentGalleryImages, getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [s, packages, recent] = await Promise.all([
    getSettings(), getPackages(), getRecentGalleryImages(1),
  ]);
  const nav = buildNav({
    banquets: packages.some((p) => p.kind === "banquet"),
    sadaqa: packages.some((p) => p.kind === "sadaqa"),
    gallery: recent.length > 0,
  });
  return (
    <CartProvider>
      <Header nav={nav} name={s.restaurantName} logoUrl={s.logoLightUrl} phone={s.phone} phoneHref={telHref(s.phone)} />
      <main>{children}</main>
      <Footer s={s} />
    </CartProvider>
  );
}
