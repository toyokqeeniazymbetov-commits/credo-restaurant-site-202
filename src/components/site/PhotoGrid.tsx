import { Section } from "./Section";
import { SmartImage } from "./SmartImage";
import type { GalleryImage } from "@/lib/queries";

interface Props { id: string; title: string; images: GalleryImage[]; tone?: "dark" | "graphite" | "light" }

/** Раздел с фотографиями показывается, только если администратор загрузил фото. */
export function PhotoGrid({ id, title, images, tone = "dark" }: Props) {
  if (!images.length) return null;
  return (
    <Section id={id} tone={tone} title={title}>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {images.map((img, i) => (
          <li key={img.id} className={`relative overflow-hidden rounded-xl ${i === 0 ? "col-span-2 row-span-2 aspect-square" : "aspect-square"}`}>
            <SmartImage src={img.url} alt={img.caption ?? title} sizes="(min-width:768px) 25vw, 50vw" />
          </li>
        ))}
      </ul>
    </Section>
  );
}
