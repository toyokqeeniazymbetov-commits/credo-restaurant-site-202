import { createHmac, randomBytes } from "node:crypto";

/** Случайный токен сессии (256 бит). В cookie уходит сам токен, в БД — только его HMAC. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string, secret: string): string {
  return createHmac("sha256", secret).update(token).digest("hex");
}
