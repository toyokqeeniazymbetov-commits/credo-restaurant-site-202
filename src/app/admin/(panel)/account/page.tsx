import { requireUser } from "@/lib/auth/guard";
import { PasswordForm } from "./PasswordForm";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <div>
      <h1 className="h2">Мой пароль</h1>
      <p className="lead mb-6">{user.email}</p>
      <PasswordForm />
    </div>
  );
}
