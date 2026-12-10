interface Props { name: string; logoUrl: string | null; className?: string }

/* Если логотип не загружен, показываем текст CREDO. */
export function Logo({ name, logoUrl, className = "h-8" }: Props) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt={name} className={`${className} w-auto`} />;
  }
  return <span className="text-xl font-extrabold tracking-[0.18em]">{name}</span>;
}
