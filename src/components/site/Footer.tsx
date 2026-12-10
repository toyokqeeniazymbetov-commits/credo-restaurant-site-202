import { Logo } from "./Logo";
import { telHref } from "@/lib/contact";
import type { SiteSettings } from "@/lib/queries";

export function Footer({ s }: { s: SiteSettings }) {
  return (
    <footer className="border-t border-milk/10 py-10">
      <div className="container-x flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Logo name={s.restaurantName} logoUrl={s.logoLightUrl} />
          <p className="mt-2 text-sm text-beige/80">{s.tagline}</p>
        </div>
        <div className="text-sm text-milk/70 sm:text-right">
          {s.address && <p>{s.address}</p>}
          {s.phone && <p><a href={telHref(s.phone) ?? undefined}>{s.phone}</a></p>}
          <p className="mt-2 text-milk/40">© {new Date().getFullYear()} {s.restaurantName}</p>
        </div>
      </div>
    </footer>
  );
}
