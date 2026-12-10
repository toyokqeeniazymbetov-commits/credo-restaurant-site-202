import { Section } from "./Section";
import { telHref, whatsappHref } from "@/lib/contact";
import type { SiteSettings, WorkingDay } from "@/lib/queries";

const DAYS = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];

export function Contacts({ s, hours }: { s: SiteSettings; hours: WorkingDay[] }) {
  const wa = whatsappHref(s.whatsappNumber, "Здравствуйте!");
  const socials = [
    ...(s.instagramUrl ? [{ label: "Instagram", url: s.instagramUrl }] : []),
    ...s.socialLinks,
  ];
  return (
    <Section id="contacts" tone="light" title="Контакты" intro={s.contactText ?? undefined}>
      <div className="grid gap-10 md:grid-cols-2">
        <dl className="space-y-5">
          {s.address && <div><dt className="text-sm font-semibold text-ink/60">Адрес</dt><dd className="text-xl font-bold">{s.address}</dd></div>}
          {s.phone && <div><dt className="text-sm font-semibold text-ink/60">Телефон</dt>
            <dd className="text-xl font-bold"><a href={telHref(s.phone) ?? undefined}>{s.phone}</a></dd></div>}
          {socials.length > 0 && <div><dt className="text-sm font-semibold text-ink/60">Мы в сети</dt>
            <dd className="flex flex-wrap gap-x-5 gap-y-1 font-bold">
              {socials.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{x.label}</a>)}
            </dd></div>}
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-gold">Написать в WhatsApp</a>}
            {s.mapUrl && <a href={s.mapUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">Открыть на карте</a>}
          </div>
        </dl>
        {hours.length > 0 && (
          <div>
            <h3 className="mb-3 text-sm font-semibold text-ink/60">Время работы</h3>
            <ul className="divide-y divide-ink/15 border-y border-ink/15">
              {hours.map((h) => (
                <li key={h.day_of_week} className="flex justify-between py-2.5">
                  <span>{DAYS[h.day_of_week]}</span>
                  <span className="font-semibold">{h.is_closed || !h.opens_at || !h.closes_at ? "Выходной" : `${h.opens_at}–${h.closes_at}`}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Section>
  );
}
