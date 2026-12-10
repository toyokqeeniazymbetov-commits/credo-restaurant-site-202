import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { ALLOWED_TYPES, MAX_UPLOAD_BYTES, pathAllowed } from "@/lib/photo-rules";

export const dynamic = "force-dynamic";

/**
 * Выдаёт браузеру одноразовый токен на прямую загрузку в Vercel Blob. Токен выдаётся только авторизованному
 * Owner/Admin, только для папок dishes/<id>/ и categories/<id>/, только для JPG/PNG/WebP и до 10 МБ.
 * Сами файлы через наш сервер не проходят и локально не сохраняются.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body, request,
      onBeforeGenerateToken: async (pathname) => {
        const origin = request.headers.get("origin");
        if (origin && new URL(origin).host !== request.headers.get("host")) throw new Error("forbidden");
        const user = await getCurrentUser();
        if (!user || !can(user.role, "content.manage")) throw new Error("forbidden");
        if (!pathAllowed(pathname)) throw new Error("bad-path");
        return {
          allowedContentTypes: [...ALLOWED_TYPES],
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: user.id }),
        };
      },
      // Регистрация файла в БД выполняется отдельным действием registerPhotoAction (работает и на localhost)
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "error";
    const status = msg === "forbidden" ? 403 : 400;
    if (status === 400) console.error("[photos.upload]", msg);
    return NextResponse.json({ error: status === 403 ? "Нет доступа" : "Не удалось начать загрузку" }, { status });
  }
}
