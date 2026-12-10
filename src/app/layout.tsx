import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { query } from "@/lib/db";

const manrope = Manrope({
  subsets: ["cyrillic", "latin"],
  variable: "--font-manrope",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  let icon: string | undefined;
  try {
    const r = await query<{ value: unknown }>("SELECT value FROM site_settings WHERE key = 'favicon_url'");
    if (typeof r[0]?.value === "string" && r[0].value) icon = r[0].value;
  } catch { /* без базы остаётся значок по умолчанию */ }
  return { title: "CREDO RESTAURANT", description: "Вкусно. Уютно. Для Вас!", ...(icon ? { icons: { icon } } : {}) };
}

export const viewport: Viewport = { themeColor: "#0c0c0d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={manrope.variable}>
      <body className="min-h-dvh bg-ink text-milk">{children}</body>
    </html>
  );
}
