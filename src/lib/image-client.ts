"use client";

import { MAX_SIDE_PX } from "@/lib/photo-rules";

/** Уменьшает фото с телефона (до 2000 px по длинной стороне) и сохраняет как JPEG: быстрее загрузка, меньше места в хранилище. */
export async function prepareImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Не удалось открыть изображение. Используйте JPG, PNG или WebP.");
  }
  const scale = Math.min(1, MAX_SIDE_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Браузер не может обработать изображение.");
  ctx.fillStyle = "#ffffff"; // прозрачные PNG получают белый фон
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.86));
  if (!blob) throw new Error("Не удалось подготовить изображение.");
  return blob;
}
