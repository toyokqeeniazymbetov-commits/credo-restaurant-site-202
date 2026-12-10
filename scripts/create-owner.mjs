// Безопасное создание ПЕРВОГО владельца. Пароль вводится в терминале (не сохраняется в истории и файлах).
// Использование: OWNER_EMAIL=you@example.com OWNER_NAME="Имя" npm run owner:create
import readline from "node:readline";
import bcrypt from "bcryptjs";
import pg from "pg";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const email = (process.env.OWNER_EMAIL || "").trim().toLowerCase();
const name = (process.env.OWNER_NAME || "Владелец").trim();
if (!url) { console.error("Не задан DATABASE_URL. См. .env.example"); process.exit(1); }
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error("Укажите корректный OWNER_EMAIL"); process.exit(1); }

function askHidden(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(prompt)) rl.output.write(s); else rl.output.write(""); };
    rl.question(prompt, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
  });
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const existing = await client.query("SELECT 1 FROM users WHERE role = 'owner' LIMIT 1");
  if (existing.rowCount) { console.error("Владелец уже существует. Новых владельцев через скрипт создавать нельзя."); process.exit(1); }

  const p1 = await askHidden("Пароль (минимум 12 символов): ");
  if (p1.length < 12) { console.error("Пароль слишком короткий."); process.exit(1); }
  const p2 = await askHidden("Повторите пароль: ");
  if (p1 !== p2) { console.error("Пароли не совпадают."); process.exit(1); }

  const hash = await bcrypt.hash(p1, 12);
  await client.query("INSERT INTO users (email, name, password_hash, role) VALUES ($1,$2,$3,'owner')", [email, name, hash]);
  console.log(`Владелец ${email} создан.`);
} finally {
  await client.end();
}
