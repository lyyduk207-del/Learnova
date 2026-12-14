import { AppShell } from "@/components/shell/AppShell";
import { requireUser } from "@/lib/auth/session";
import { signOutAction } from "@/modules/access/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("student");
  return (
    <AppShell user={{ fullName: user.fullName, email: user.email, role: user.role }} signOutAction={signOutAction}>
      {children}
    </AppShell>
  );
}
