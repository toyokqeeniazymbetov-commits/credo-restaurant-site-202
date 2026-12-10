"use client";

import { useEffect, useRef } from "react";
import { SmartImage } from "@/components/site/SmartImage";
import type { PhotoRef } from "@/lib/bookings/db";

export function PhotoDialog({ title, images, onClose }: { title: string; images: PhotoRef[] | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (images && !el.open) el.showModal();
    if (!images && el.open) el.close();
    document.body.style.overflow = images ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [images]);
  return (
    <dialog ref={ref} className="dish-dialog" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      {images && (
        <div>
          <div className="dish-gallery">
            {images.map((im, i) => (
              <div key={im.url}><SmartImage src={im.url} alt={im.caption ?? `${title}, фото ${i + 1}`} sizes="34rem" />
                {im.caption && <p className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-1.5 text-sm">{im.caption}</p>}</div>
            ))}
          </div>
          <div className="flex items-center justify-between p-4">
            <p className="font-bold">{title}{images.length > 1 && <span className="ml-2 text-xs font-normal text-milk/50">листайте ({images.length})</span>}</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => ref.current?.close()}>Закрыть</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
