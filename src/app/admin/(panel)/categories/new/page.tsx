import { requirePermission } from "@/lib/auth/guard";
import { categoryOptions } from "@/lib/admin/menu-db";
import { isUuid } from "@/lib/admin/util";
import { CategoryForm } from "../CategoryForm";

export const dynamic = "force-dynamic";

export default async function NewCategoryPage({ searchParams }: { searchParams: Promise<{ parent?: string }> }) {
  await requirePermission("content.manage");
  const { parent } = await searchParams;
  const parents = await categoryOptions({ onlyTop: true });
  return (
    <div className="max-w-3xl">
      <h1 className="h2 mb-6">Новая категория</h1>
      <CategoryForm parents={parents} initial={{ status: "draft", allow_online_order: "on", parent_id: isUuid(parent) ? parent : "" }} />
    </div>
  );
}
