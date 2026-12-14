import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { Card, CardTitle } from "@/components/ui/Card";
import { AuthForm } from "@/components/auth/AuthForm";
import { changePasswordAction } from "@/modules/access/account-actions";
import { MfaPanel } from "@/components/settings/MfaPanel";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Cài đặt" };

export default async function SettingsPage() {
  await requireUser();
  const supabase = await createClient();
  const { data: factors } = supabase ? await supabase.auth.mfa.listFactors() : { data: null };
  const enabledFactorId = factors?.totp?.[0]?.id ?? null;
  return (
    <div className="flex max-w-xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold">Cài đặt</h1>
      <Card>
        <CardTitle className="mb-4">Đổi mật khẩu</CardTitle>
        <AuthForm
          action={changePasswordAction}
          submitLabel="Đổi mật khẩu"
          fields={[
            { name: "password", label: "Mật khẩu mới", type: "password", autoComplete: "new-password" },
            { name: "confirm", label: "Nhập lại mật khẩu mới", type: "password", autoComplete: "new-password" },
          ]}
        />
      </Card>
      <Card>
        <CardTitle className="mb-4">Xác thực hai lớp (2FA)</CardTitle>
        <MfaPanel enabledFactorId={enabledFactorId} />
      </Card>
    </div>
  );
}
