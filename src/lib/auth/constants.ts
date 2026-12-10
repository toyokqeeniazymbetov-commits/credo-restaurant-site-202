// Безопасно для Edge (middleware): без Node-зависимостей.
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-credo_session" : "credo_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 дней
export const LOGIN_PATH = "/admin/login";
