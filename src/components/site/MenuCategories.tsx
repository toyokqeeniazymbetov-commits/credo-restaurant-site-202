import Link from "next/link";
import { Section } from "./Section";
import { SmartImage } from "./SmartImage";
import type { HomeCategory } from "@/lib/queries";

function dishesWord(n: number) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "блюдо";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "блюда";
  return "блюд";
}

export function MenuCategories({ categories }: { categories: HomeCategory[] }) {
  if (!categories.length) return null;
  return (
    <Section id="menu" tone="light" title="Меню">
      <ul>
        {categories.map((c) => (
          <li key={c.id}>
            <Link href={`/menu#${c.slug}`} className="index-row">
            <span className="index-thumb"><SmartImage src={c.cover_url} alt="" sizes="64px" label="C" /></span>
            <div>
              <h3 className="index-name">{c.name}</h3>
              {c.name_alt && <p className="text-sm text-ink/60">{c.name_alt}</p>}
              {c.description && <p className="mt-1 max-w-xl text-sm text-ink/70">{c.description}</p>}
            </div>
            <span className="whitespace-nowrap text-sm font-semibold text-ink/60">{c.dish_count} {dishesWord(c.dish_count)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/menu" className="btn btn-gold mt-10">Открыть полное меню</Link>
    </Section>
  );
}
