import { requirePermission } from "@/lib/auth/guard";
import { query } from "@/lib/db";
import { ConfirmButton } from "./ConfirmButton";
import { createAdminAction, deleteAdminAction, resetAdminPasswordAction, toggleAdminAction } from "./actions";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, [string, boolean]> = {
  created: ["Администратор создан.", true], deleted: ["Администратор удалён.", true],
  activated: ["Учётная запись включена.", true], deactivated: ["Учётная запись отключена, сессии завершены.", true],
  reset: ["Пароль изменён, сессии пользователя завершены.", true],
  invalid: ["Проверьте введённые данные.", false], weak: ["Пароль не подходит: минимум 12 символов, без простых и распространённых паролей.", false],
  exists: ["Пользователь с таким email уже существует.", false], notfound: ["Администратор не найден.", false],
  error: ["Не удалось выполнить операцию.", false],
};

interface Row { id: string; email: string; name: string; role: "owner" | "admin"; is_active: boolean; last_login_at: Date | null }

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const me = await requirePermission("users.manage");
  const { m } = await searchParams;
  const flash = m ? MESSAGES[m] : undefined;
  const users = await query<Row>("SELECT id, email, name, role, is_active, last_login_at FROM users ORDER BY role DESC, created_at");

  return (
    <div className="max-w-3xl">
      <h1 className="h2">Администраторы</h1>
      <p className="lead">Владелец создаёт и удаляет администраторов. Публичной регистрации нет. Администраторы не могут управлять учётными записями.</p>
      {flash && <p role="status" className={`mt-6 rounded-lg border px-4 py-3 text-sm ${flash[1] ? "border-gold/50 bg-gold/10 text-beige" : "border-red-400/40 bg-red-500/10 text-red-200"}`}>{flash[0]}</p>}

      <h2 className="mb-3 mt-10 text-lg font-bold">Добавить администратора</h2>
      <form action={createAdminAction} className="adm-card grid gap-3 p-5 sm:grid-cols-2">
        <input name="name" required maxLength={100} placeholder="Имя" aria-label="Имя" className="adm-input" />
        <input name="email" type="email" required placeholder="Email" aria-label="Email" autoComplete="off" className="adm-input" />
        <input name="password" type="password" required minLength={12} placeholder="Пароль (от 12 символов)" aria-label="Пароль" autoComplete="new-password" className="adm-input sm:col-span-2" />
        <button type="submit" className="btn btn-gold sm:col-span-2">Создать администратора</button>
      </form>

      <h2 className="mb-3 mt-10 text-lg font-bold">Учётные записи</h2>
      <ul className="space-y-3">
        {users.map((u) => (
          <li key={u.id} className="adm-card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-bold">{u.name}{u.id === me.id && <span className="ml-2 text-xs font-semibold text-milk/50">это вы</span>}</p>
              <p className="text-xs font-semibold text-gold">{u.role === "owner" ? "Владелец" : "Администратор"}{!u.is_active && " · отключён"}</p>
            </div>
            <p className="text-sm text-milk/60">{u.email}</p>
            <p className="text-xs text-milk/40">Последний вход: {u.last_login_at ? new Date(u.last_login_at).toLocaleString("ru-RU") : "ещё не входил"}</p>
            {u.role === "admin" && (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <form action={toggleAdminAction}>
                    <input type="hidden" name="id" value={u.id} /><input type="hidden" name="active" value={String(!u.is_active)} />
                    <button type="submit" className="btn btn-ghost btn-sm">{u.is_active ? "Отключить" : "Включить"}</button>
                  </form>
                  <form action={deleteAdminAction}>
                    <input type="hidden" name="id" value={u.id} />
                    <ConfirmButton message={`Удалить администратора ${u.name}? Это действие нельзя отменить.`} className="btn btn-ghost btn-danger btn-sm">Удалить</ConfirmButton>
                  </form>
                </div>
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-gold">Задать новый пароль</summary>
                  <form action={resetAdminPasswordAction} className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input type="hidden" name="id" value={u.id} />
                    <input name="password" type="password" required minLength={12} autoComplete="new-password" placeholder="Новый пароль" aria-label="Новый пароль" className="adm-input" />
                    <button type="submit" className="btn btn-gold btn-sm">Сохранить</button>
                  </form>
                </details>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
