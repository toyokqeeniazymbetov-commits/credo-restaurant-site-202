"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { upload } from "@vercel/blob/client";
import { SmartImage } from "@/components/site/SmartImage";
import { deletePhotoAction, movePhotoAction, registerPhotoAction, setCaptionAction, setMainPhotoAction, type PhotoResult } from "@/lib/admin/photo-actions";
import { PACKAGE_SUBS, type LinkKind, type PhotoItem } from "@/lib/admin/photo-config";
import { prepareImage } from "@/lib/image-client";
import { ALLOWED_TYPES, checkFile, uploadPrefix, type PhotoKind } from "@/lib/photo-rules";

export type Photo = Pick<PhotoItem, "id" | "url" | "isMain"> & Partial<PhotoItem>;
interface Props { kind: PhotoKind; targetId: string; photos: Photo[]; storageReady: boolean }
interface Job { name: string; state: "work" | "ok" | "err"; msg?: string }

export function PhotoManager({ kind, targetId, photos, storageReady }: Props) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const single = kind === "category" || kind === "site";
  const [sub, setSub] = useState("general");
  const captions = kind === "zone" || kind === "booth" || kind === "package" || kind === "gallery";
  const accept = ALLOWED_TYPES.join(",");

  async function uploadOne(file: File, replaceId?: string): Promise<string | null> {
    const bad = checkFile(file);
    if (bad) return bad;
    try {
      const blob = await prepareImage(file);
      const res = await upload(`${uploadPrefix(kind, targetId)}photo.jpg`, blob, {
        access: "public", handleUploadUrl: "/api/admin/photos/upload", contentType: "image/jpeg",
      });
      const r = await registerPhotoAction({ kind, targetId, url: res.url, replaceId, sub: kind === "package" ? sub : undefined });
      return "error" in r ? r.error : null;
    } catch (e) {
      return e instanceof Error && e.message ? e.message : "Не удалось загрузить фото.";
    }
  }

  async function onPick(files: FileList | null, replaceId?: string) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files);
    setJobs(list.map((f) => ({ name: f.name, state: "work" })));
    for (let i = 0; i < list.length; i++) {
      const err = await uploadOne(list[i], replaceId);
      setJobs((j) => j.map((x, k) => (k === i ? { ...x, state: err ? "err" : "ok", msg: err ?? undefined } : x)));
    }
    router.refresh();
  }

  async function act(key: string, fn: () => Promise<PhotoResult>) {
    setBusy(key); setError(null);
    const r = await fn();
    setBusy(null);
    if ("error" in r) setError(r.error);
    router.refresh();
  }

  if (!storageReady) {
    return <p className="rounded-lg border border-gold/50 bg-gold/10 px-4 py-3 text-sm text-beige">
      Хранилище фотографий не подключено: не задана переменная BLOB_READ_WRITE_TOKEN. Инструкция в README (раздел «Vercel Blob»).</p>;
  }

  return (
    <div>
      {photos.length === 0 && <p className="mb-3 text-sm text-milk/60">Фото пока нет: на сайте показывается заглушка или стандартное оформление. Это не мешает публикации.</p>}
      {photos.length > 0 && (
        <ul className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((p, i) => (
            <li key={p.id} className="adm-card overflow-hidden">
              <div className="relative aspect-[4/3]">
                <SmartImage src={p.url} alt="Фото" sizes="(min-width:640px) 12rem, 45vw" />
                {kind === "dish" && p.isMain && <span className="badge badge-gold absolute left-2 top-2">Главное</span>}
              </div>
              <div className="flex flex-wrap gap-1.5 p-2">
                <label className={`btn btn-ghost btn-sm cursor-pointer ${busy ? "opacity-50" : ""}`}>
                  Заменить
                  <input type="file" accept={accept} className="sr-only" disabled={Boolean(busy)}
                    onChange={(e) => { const f = e.target.files; void onPick(f, single ? undefined : p.id).then(() => { e.target.value = ""; }); }} />
                </label>
                <button type="button" className="btn btn-ghost btn-danger btn-sm" disabled={Boolean(busy)}
                  onClick={() => { if (window.confirm("Удалить фото? Само блюдо или категория останутся.")) void act(`d${p.id}`, () => deletePhotoAction({ kind, targetId, photoId: p.id })); }}>
                  {busy === `d${p.id}` ? "…" : "Удалить"}
                </button>
                {kind === "dish" && !p.isMain && <button type="button" className="btn btn-ghost btn-sm" disabled={Boolean(busy)} onClick={() => void act(`m${p.id}`, () => setMainPhotoAction({ targetId, photoId: p.id }))}>Главное</button>}
                {!single && i > 0 && <button type="button" className="btn btn-ghost btn-sm !px-3" aria-label="Левее" disabled={Boolean(busy)} onClick={() => void act(`u${p.id}`, () => movePhotoAction({ kind: kind as LinkKind, targetId, photoId: p.id, dir: "up" }))}>←</button>}
                {!single && i < photos.length - 1 && <button type="button" className="btn btn-ghost btn-sm !px-3" aria-label="Правее" disabled={Boolean(busy)} onClick={() => void act(`n${p.id}`, () => movePhotoAction({ kind: kind as LinkKind, targetId, photoId: p.id, dir: "down" }))}>→</button>}
              </div>
              {captions && (
                <input defaultValue={p.caption ?? ""} maxLength={200} placeholder="Подпись" aria-label="Подпись к фото" className="adm-input !min-h-9 !rounded-lg !text-sm m-2 !w-[calc(100%-1rem)]"
                  onBlur={(e) => { if (e.target.value !== (p.caption ?? "")) void act(`c${p.id}`, () => setCaptionAction({ kind: kind as LinkKind, targetId, photoId: p.id, caption: e.target.value })); }} />
              )}
              {kind === "package" && p.sub && <p className="px-2 pb-2 text-xs text-milk/50">{PACKAGE_SUBS[p.sub as keyof typeof PACKAGE_SUBS] ?? p.sub}</p>}
            </li>
          ))}
        </ul>
      )}
      {kind === "package" && (
        <div className="mb-3 max-w-xs"><label className="adm-label" htmlFor="pkg-sub">Тип новых фото</label>
          <select id="pkg-sub" value={sub} onChange={(e) => setSub(e.target.value)} className="adm-input">{Object.entries(PACKAGE_SUBS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      )}

      {(!single || photos.length === 0) && (
        <label className="btn btn-gold cursor-pointer">
          {kind === "category" ? "Загрузить обложку" : single ? "Загрузить изображение" : "Добавить фото"}
          <input type="file" accept={accept} multiple={!single} className="sr-only" disabled={Boolean(busy)}
            onChange={(e) => { const f = e.target.files; void onPick(f).then(() => { e.target.value = ""; }); }} />
        </label>
      )}
      <p className="mt-2 text-xs text-milk/50">JPG, PNG или WebP до 25 МБ. Фото автоматически уменьшаются до 2000 px.</p>

      {error && <p role="alert" className="mt-3 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
      {jobs.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm" aria-live="polite">
          {jobs.map((j, i) => (
            <li key={i} className={j.state === "err" ? "text-red-200" : j.state === "ok" ? "text-beige" : "text-milk/70"}>
              {j.state === "work" ? "⏳ " : j.state === "ok" ? "✓ " : "✗ "}{j.name}{j.msg ? `: ${j.msg}` : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
