import { requirePermission } from "@/lib/auth/guard";
import { categoryOptions } from "@/lib/admin/menu-db";
import { isUuid } from "@/lib/admin/util";
import { DishForm } from "../DishForm";

export const dynamic = "force-dynamic";

export default async function NewDishPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  await requirePermission("content.manage");
  const { category } = await searchParams;
  const categories = await categoryOptions();
  return (
    <div className="max-w-3xl">
      <h1 className="h2 mb-6">Новое блюдо</h1>
      <DishForm categories={categories} initial={{ availability: "in_stock", status: "draft", sort_order: "0", category_id: isUuid(category) ? category : "" }} />
    </div>
  );
}
