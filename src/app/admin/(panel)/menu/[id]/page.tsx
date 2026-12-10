import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "../../users/ConfirmButton";
import { Flash } from "@/components/admin/Flash";
import { PhotoManager } from "@/components/admin/PhotoManager";
import { requirePermission } from "@/lib/auth/guard";
import { categoryOptions, getDish, listDishPhotos } from "@/lib/admin/menu-db";
import { isUuid } from "@/lib/admin/util";
import { DishForm } from "../DishForm";
import { deleteDishAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function EditDishPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  await requirePermission("content.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const dish = await getDish(id);
  if (!dish) notFound();
  const { m } = await searchParams;
  const [categories, photos] = await Promise.all([categoryOptions(), listDishPhotos(id)]);
  const visible = dish.status === "published";

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="h2">{dish.name}</h1>
          <p className="mt-2 text-sm text-milk/60">{visible ? "Опубликовано: видно посетителям." : dish.status === "hidden" ? "Скрыто: посетители не видят." : "Черновик: посетители не видят."}</p>
        </div>
        <Link href={`/admin/preview/dish/${dish.id}`} className="btn btn-ghost btn-sm">Предпросмотр</Link>
      </div>
      <Flash m={m} />
      {dish.is_age_restricted && <p className="mb-4 rounded-lg border border-gold/50 bg-gold/10 px-4 py-3 text-sm text-beige">Блюдо с возрастным ограничением (18+): онлайн-заказ через сайт невозможен. Признак нельзя снять.</p>}
      <DishForm id={dish.id} categories={categories} initial={{
        name: dish.name, name_alt: dish.name_alt ?? "", category_id: dish.category_id ?? "", price: dish.price_tzs == null ? "" : String(dish.price_tzs),
        description: dish.description ?? "", composition: dish.composition ?? "", availability: dish.availability,
        stock_qty: dish.stock_qty == null ? "" : String(dish.stock_qty), sort_order: String(dish.sort_order), status: dish.status,
        is_popular: dish.is_popular ? "on" : "", is_new: dish.is_new ? "on" : "", needs_review: dish.needs_review ? "on" : "", review_note: dish.review_note ?? "",
      }} />
      <section id="photos" className="adm-card mt-10 p-4 sm:p-5">
        <h2 className="mb-3 font-bold">Фотографии</h2>
        <PhotoManager kind="dish" targetId={dish.id} photos={photos} storageReady={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} />
      </section>

      <section className="adm-card mt-6 p-4 sm:p-5">
        <h2 className="font-bold">Удаление</h2>
        <p className="mt-1 text-sm text-milk/60">Блюдо исчезнет из меню. В уже оформленных заказах названия и цены сохранятся. Если нужно просто убрать блюдо с сайта, лучше выберите статус «Скрыто».</p>
        <form action={deleteDishAction} className="mt-3">
          <input type="hidden" name="id" value={dish.id} />
          <ConfirmButton message={`Удалить блюдо «${dish.name}»? Это действие нельзя отменить.`} className="btn btn-ghost btn-danger btn-sm">Удалить блюдо</ConfirmButton>
        </form>
      </section>
    </div>
  );
}
