import { Flash } from "@/components/admin/Flash";
import { OrdersTable } from "@/components/admin/OrdersTable";
import { requirePermission } from "@/lib/auth/guard";
import { query } from "@/lib/db";
import { normalize } from "@/lib/menu-logic";

export const dynamic = "force-dynamic";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ m?: string; q?: string }> }) {
  await requirePermission("orders.manage");
  const sp = await searchParams;
  const rows = await query<{ id: string; order_number: string; status: string; service_type: "delivery" | "pickup" | "dine_in"; customer_name: string; phone: string; total_tzs: number; created_at: Date }>(
    `SELECT id, order_number, status, service_type, customer_name, phone, total_tzs, created_at FROM orders
     WHERE status NOT IN ('completed','cancelled') ORDER BY created_at DESC LIMIT 200`);
  const q = normalize(sp.q ?? "");
  const list = q ? rows.filter((r) => normalize(`${r.order_number} ${r.customer_name} ${r.phone}`).includes(q)) : rows;
  return (
    <div className="max-w-4xl">
      <h1 className="h2 mb-2">Заказы</h1>
      <p className="lead mb-6">Активные заказы. Завершённые и отменённые находятся в «Истории заказов».</p>
      <Flash m={sp.m} />
      <form method="get" className="mb-4 flex gap-2"><input name="q" defaultValue={sp.q} placeholder="Номер, имя или телефон" aria-label="Поиск" className="adm-input" /><button className="btn btn-gold btn-sm" type="submit">Найти</button></form>
      <OrdersTable rows={list} empty="Активных заказов нет." />
    </div>
  );
}
