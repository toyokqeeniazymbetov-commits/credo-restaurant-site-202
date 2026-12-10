import Link from "next/link";
import { formatTzs } from "@/lib/format";
import { SERVICE_LABEL, STATUS_LABEL, type OrderStatus } from "@/lib/orders/status";

type Row = { id: string; order_number: string; status: string; service_type: "delivery" | "pickup" | "dine_in"; customer_name: string; phone: string; total_tzs: number; created_at: Date };

export const fmtDate = (d: Date) => new Date(d).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function OrdersTable({ rows, empty }: { rows: Row[]; empty: string }) {
  if (!rows.length) return <div className="adm-card p-8 text-center text-milk/70">{empty}</div>;
  return (
    <ul className="space-y-2">
      {rows.map((o) => (
        <li key={o.id}>
          <Link href={`/admin/orders/${o.id}`} className="adm-card grid gap-1 p-4 hover:border-gold/60 sm:grid-cols-[8rem_1fr_9rem_8rem] sm:items-center sm:gap-4">
            <span className="font-bold">{o.order_number}<span className="block text-xs font-normal text-milk/50">{fmtDate(o.created_at)}</span></span>
            <span className="min-w-0"><span className="block truncate">{o.customer_name}</span><span className="text-sm text-milk/55">{o.phone} · {SERVICE_LABEL[o.service_type]}</span></span>
            <span className="font-extrabold text-gold">{formatTzs(o.total_tzs)}</span>
            <span className={`pill w-fit ${o.status === "awaiting_confirmation" || o.status === "new" ? "pill-published" : o.status === "cancelled" ? "pill-hidden" : "pill-draft"}`}>{STATUS_LABEL[o.status as OrderStatus] ?? o.status}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
