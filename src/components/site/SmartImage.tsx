import Image from "next/image";

interface Props {
  src: string | null;
  alt: string;
  sizes: string;
  priority?: boolean;
  label?: string;
}

/** Фото или аккуратная заглушка: сломанных изображений на сайте нет. Родитель должен быть relative и иметь размеры. */
export function SmartImage({ src, alt, sizes, priority, label = "CREDO" }: Props) {
  if (!src) {
    return (
      <div className="placeholder-tile absolute inset-0" role="img" aria-label={alt}>
        <span>{label}</span>
      </div>
    );
  }
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />;
}
