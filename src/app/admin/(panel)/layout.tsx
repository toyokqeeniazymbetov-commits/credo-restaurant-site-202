import { AdminShell } from "@/components/admin/AdminShell";
import { navForRole } from "@/lib/admin-nav";
import { requireUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AdminShell nav={navForRole(user.role)} user={{ name: user.name, email: user.email, role: user.role }}>
      {children}
    </AdminShell>
  );
}
