import { Section } from "./Section";
import { SmartImage } from "./SmartImage";
import { formatTzs } from "@/lib/format";
import type { HomeDish } from "@/lib/queries";

export function PopularDishes({ dishes }: { dishes: HomeDish[] }) {
  if (!dishes.length) return null;
  return (
    <Section id="popular" title="Популярные блюда">
      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {dishes.map((d) => (
          <li key={d.id} className="dish-card">
            <div className="relative aspect-[4/3]">
              <SmartImage src={d.image_url} alt={d.name} sizes="(min-width:1024px) 18rem, 50vw" />
            </div>
            <div className="flex flex-1 flex-col gap-1 p-4">
              <h3 className="font-bold leading-snug">{d.name}</h3>
              {d.name_alt && <p className="text-sm text-beige/70">{d.name_alt}</p>}
              <p className="mt-auto pt-3 text-lg font-extrabold text-gold">{formatTzs(d.price_tzs)}</p>
              {d.availability === "out_of_stock" && <p className="text-sm text-milk/60">Временно нет в наличии</p>}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
