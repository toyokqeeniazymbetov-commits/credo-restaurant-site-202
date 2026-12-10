import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Админ-панель — CREDO",
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
