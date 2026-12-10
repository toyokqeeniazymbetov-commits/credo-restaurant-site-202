import { NextResponse, type NextRequest } from "next/server";
import { LOGIN_PATH, SESSION_COOKIE } from "@/lib/auth/constants";

/** Быстрый редирект без cookie. Это НЕ защита: настоящая проверка сессии и роли выполняется на сервере в каждой странице и действии. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname !== LOGIN_PATH && !req.cookies.get(SESSION_COOKIE)) {
    const url = req.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = "";
    if (pathname !== "/admin") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*"] };
