"use client";

import { markWhatsappOpenedAction } from "@/lib/orders/actions";

export function WhatsappButton({ orderId, href }: { orderId: string; href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-gold w-full sm:w-auto"
      onClick={() => { void markWhatsappOpenedAction(orderId); }}>
      Отправить заказ в WhatsApp
    </a>
  );
}
