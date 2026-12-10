import { Section } from "./Section";
import type { SiteSettings } from "@/lib/queries";

export function About({ s }: { s: SiteSettings }) {
  const facts = [
    { t: "Два этажа и балкон", d: "Первый этаж, второй этаж и балконная зона." },
    { t: "Кабинки", d: "Для семьи и компании: выбирайте этаж, дату и время." },
    { t: "Банкеты до 96 гостей", d: "Три предложения с разной стоимостью на человека." },
    { t: "Садақа до 180 гостей", d: "Два варианта: с вашим мясом или с мясом CREDO." },
    ...(s.deliveryEnabled || s.pickupEnabled
      ? [{ t: [s.deliveryEnabled && "Доставка", s.pickupEnabled && "самовывоз"].filter(Boolean).join(" и ").replace(/^./, (c) => c.toUpperCase()), d: "Заказ с сайта подтверждается рестораном." }]
      : []),
  ];
  return (
    <Section id="about" title="О ресторане" intro={s.aboutText}>
      <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {facts.map((f) => (
          <div key={f.t} className="border-t border-milk/15 pt-4">
            <dt className="text-lg font-bold">{f.t}</dt>
            <dd className="mt-1 text-milk/70">{f.d}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
