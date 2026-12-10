"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export interface GGallery { id: string; name: string; description: string | null; images: { id: string; url: string; caption: string | null }[] }

export function GalleryView({ galleries }: { galleries: GGallery[] }) {
  const [gid, setGid] = useState(galleries[0]?.id ?? "");
  const [idx, setIdx] = useState<number | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const g = galleries.find((x) => x.id === gid);
  const imgs = g?.images ?? [];

  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (idx !== null && !el.open) el.showModal();
    if (idx === null && el.open) el.close();
    document.body.style.overflow = idx !== null ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [idx]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (idx === null) return;
      if (e.key === "ArrowRight") setIdx((i) => (i === null ? i : (i + 1) % imgs.length));
      if (e.key === "ArrowLeft") setIdx((i) => (i === null ? i : (i - 1 + imgs.length) % imgs.length));
    };
    window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on);
  }, [idx, imgs.length]);

  if (!galleries.length) return <p className="py-12 text-center text-milk/70">Фотографии скоро появятся.</p>;
  const cur = idx !== null ? imgs[idx] : null;
  const go = (d: number) => setIdx((i) => (i === null ? i : (i + d + imgs.length) % imgs.length));
  return (
    <>
      <div className="menu-chips -mx-5 mb-6 px-5"><nav aria-label="Галереи"><ul>{galleries.map((x) => (
        <li key={x.id}><button type="button" className="chip" aria-current={x.id === gid ? "true" : undefined} onClick={() => setGid(x.id)}>{x.name}</button></li>))}</ul></nav></div>
      {g?.description && <p className="mb-4 max-w-xl text-milk/70">{g.description}</p>}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {imgs.map((im, i) => (
          <li key={im.id}><button type="button" className="relative block aspect-[4/3] w-full overflow-hidden rounded-xl" onClick={() => setIdx(i)} aria-label={im.caption ?? `${g?.name}: фото ${i + 1}`}>
            <Image src={im.url} alt={im.caption ?? ""} fill sizes="(min-width:768px) 33vw, 50vw" className="object-cover" /></button>
            {im.caption && <p className="mt-1 text-sm text-milk/60">{im.caption}</p>}</li>))}
      </ul>
      <dialog ref={ref} className="dish-dialog !w-[min(100%-1rem,56rem)]" aria-label="Просмотр фото" onClose={() => setIdx(null)} onClick={(e) => { if (e.target === e.currentTarget) setIdx(null); }}>
        {cur && (
          <div>
            <div className="relative aspect-[4/3] bg-black"><Image src={cur.url} alt={cur.caption ?? ""} fill sizes="56rem" className="object-contain" /></div>
            <div className="flex items-center justify-between gap-2 p-3">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(-1)} aria-label="Предыдущее фото">←</button>
              <p className="min-w-0 flex-1 text-center text-sm">{cur.caption ?? ""}<span className="block text-xs text-milk/50">{(idx ?? 0) + 1} / {imgs.length}</span></p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(1)} aria-label="Следующее фото">→</button>
              <button type="button" className="btn btn-gold btn-sm" onClick={() => setIdx(null)}>Закрыть</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
