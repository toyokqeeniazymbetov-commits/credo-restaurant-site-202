import Link from "next/link";
import { Section } from "./Section";
import { SmartImage } from "./SmartImage";
import { formatTzs } from "@/lib/format";
import type { HomePackage, SiteSettings } from "@/lib/queries";

function Card({ p }: { p: HomePackage }) {
  const isBanquet = p.kind === "banquet";
  const highlights = p.sections.filter((x) => x.note);
  return (
    <li className="pkg-card">
      {p.photos.length > 0 && (
        <div className="-mx-1 grid grid-cols-3 gap-1.5" aria-label="Фотографии">
          {p.photos.slice(0, 3).map((ph) => <div key={ph.url} className="relative aspect-[4/3] overflow-hidden rounded-lg"><SmartImage src={ph.url} alt={ph.caption ?? p.name} sizes="(min-width:1024px) 10rem, 30vw" /></div>)}
        </div>
      )}
      <div>
        <h3 className="text-lg font-bold">{p.name}</h3>
        {p.subtitle && <p className="text-sm opacity-70">{p.subtitle}</p>}
      </div>
      <p className="pkg-price">{formatTzs(p.price_per_person_tzs)}<span className="ml-2 text-base font-semibold opacity-60">на человека</span></p>
      <p className="text-sm font-semibold opacity-80">До {p.max_guests} гостей</p>
      {highlights.length > 0 && (
        <ul className="space-y-1 text-sm opacity-80">
          {highlights.map((h) => <li key={h.key}>{h.title}: {h.note}</li>)}
        </ul>
      )}
      <details>
        <summary>Полный состав</summary>
        <div className="space-y-4 text-sm">
          {p.sections.map((sec) => (
            <div key={sec.key}>
              <h4 className="font-bold">{sec.title}{sec.note ? ` (${sec.note.toLowerCase()})` : ""}</h4>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 opacity-80">{sec.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
      </details>
      <Link href={`/events?package=${p.id}`} className="btn btn-gold mt-auto">{isBanquet ? "Забронировать банкет" : "Забронировать садақа"}</Link>
    </li>
  );
}

export function PackageCards({ packages, s, kind }: { packages: HomePackage[]; s: SiteSettings; kind: "banquet" | "sadaqa" }) {
  const list = packages.filter((p) => p.kind === kind);
  if (!list.length) return null;
  const banquet = kind === "banquet";
  return (
    <Section id={banquet ? "banquets" : "sadaqa"} tone={banquet ? "dark" : "light"}
      title={banquet ? "Банкеты" : "Садақа"}
      intro={banquet ? "Три предложения. Цена указана за одного гостя, итог считается по числу гостей."
                     : "Два варианта поминального стола. Цена указана за одного гостя."}>
      <ul className={`grid gap-5 ${list.length >= 3 ? "lg:grid-cols-3" : "md:grid-cols-2"}`}>
        {list.map((p) => <Card key={p.id} p={p} />)}
      </ul>
    </Section>
  );
}
