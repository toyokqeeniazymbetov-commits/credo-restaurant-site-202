import type { Metadata } from "next";
import { MenuBrowser } from "@/components/menu/MenuBrowser";
import { getPublicMenu } from "@/lib/menu";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Меню — CREDO RESTAURANT",
  description: "Полное меню ресторана CREDO: кәуаптар, горячие блюда, салаты, пицца, напитки и другое.",
};

export default async function MenuPage() {
  const { categories, dishes } = await getPublicMenu();
  return (
    <div className="container-x pb-24 pt-28">
      <h1 className="h2 mb-8">Меню</h1>
      <MenuBrowser categories={categories} dishes={dishes} />
    </div>
  );
}
