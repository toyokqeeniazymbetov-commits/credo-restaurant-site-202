import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is not set"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
});

let cached: z.infer<typeof schema> | null = null;

/** Серверные переменные окружения. Проверяются при первом обращении, а не при сборке. */
export function serverEnv() {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}
