import bcrypt from "bcryptjs";

const COST = 12;

export const hashPassword = (password: string) => bcrypt.hash(password, COST);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

let dummy: Promise<string> | null = null;
/** Для сравнения, когда пользователя нет: время ответа не выдаёт, существует ли email. */
export function dummyHash(): Promise<string> {
  return (dummy ??= bcrypt.hash("credo-dummy-password", COST));
}
