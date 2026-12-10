import { Hero } from "@/components/site/Hero";
import { PopularDishes } from "@/components/site/PopularDishes";
import { MenuCategories } from "@/components/site/MenuCategories";
import { About } from "@/components/site/About";
import { PackageCards } from "@/components/site/PackageCards";
import { PhotoGrid } from "@/components/site/PhotoGrid";
import { Contacts } from "@/components/site/Contacts";
import {
  getGalleryImages, getHomeCategories, getPackages, getPopularDishes,
  getRecentGalleryImages, getSettings, getWorkingHours,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [s, categories, dishes, packages, interior, recent, hours] = await Promise.all([
    getSettings(), getHomeCategories(), getPopularDishes(), getPackages(),
    getGalleryImages("interior", 5), getRecentGalleryImages(8), getWorkingHours(),
  ]);
  return (
    <>
      <Hero s={s} />
      <PopularDishes dishes={dishes} />
      <MenuCategories categories={categories} />
      <About s={s} />
      <PhotoGrid id="interior" title="Интерьер" images={interior} tone="graphite" />
      <PackageCards packages={packages} s={s} kind="banquet" />
      <PackageCards packages={packages} s={s} kind="sadaqa" />
      <PhotoGrid id="gallery" title="Галерея" images={recent} />
      <Contacts s={s} hours={hours} />
    </>
  );
}
