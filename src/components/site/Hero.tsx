import Image from "next/image";
import Link from "next/link";
import { HeroTitle } from "./HeroTitle";
import { Logo } from "./Logo";
import type { SiteSettings } from "@/lib/queries";

export function Hero({ s }: { s: SiteSettings }) {
  return (
    <section id="top" className="hero">
      {s.heroImageUrl ? (
        <Image src={s.heroImageUrl} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
      ) : (
        <div className="hero-bg-fallback" />
      )}
      <div className="hero-shade" />

      <div className="container-x pb-14 pt-32 sm:pb-20">
        {!s.restaurantOpen && (
          <p className="mb-6 inline-block rounded-full border border-gold/60 px-4 py-1.5 text-sm font-semibold text-beige">
            Сейчас ресторан временно закрыт
          </p>
        )}
        {s.logoLightUrl
          ? <Logo name={s.restaurantName} logoUrl={s.logoLightUrl} className="h-20 sm:h-28" />
          : <p className="hero-mark" aria-hidden="true">{s.restaurantName}</p>}
        <div className="hero-rule" />
        <HeroTitle text={s.heroTitle} />
        <p className="mt-5 max-w-xl text-lg text-milk/80">{s.heroText}</p>
        <div className="mt-9 flex flex-col gap-3 sm:flex-row">
          <Link href="/menu" className="btn btn-gold">Посмотреть меню</Link>
          <Link href="/booking" className="btn btn-ghost">Забронировать столик</Link>
          <a href="/#banquets" className="btn btn-ghost">Банкет</a>
        </div>
      </div>
    </section>
  );
}
