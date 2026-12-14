import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { Card, CardTitle } from "@/components/ui/Card";
import { AuthForm } from "@/components/auth/AuthForm";
import { updateProfileAction } from "@/modules/access/account-actions";
import { ROLE_LABEL } from "@/modules/access/roles";

export const metadata: Metadata = { title: "Hồ sơ" };

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <div className="flex max-w-xl flex-col gap-5">
      <h1 className="text-2xl font-extrabold">Hồ sơ cá nhân</h1>
      <Card>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-plum-soft">Email</dt>
          <dd className="font-semibold">{user.email}</dd>
          <dt className="text-plum-soft">Vai trò</dt>
          <dd className="font-semibold">{ROLE_LABEL[user.role]}</dd>
        </dl>
      </Card>
      <Card>
        <CardTitle className="mb-4">Thông tin hiển thị</CardTitle>
        <AuthForm
          action={updateProfileAction}
          submitLabel="Lưu hồ sơ"
          fields={[{ name: "fullName", label: "Họ và tên", type: "text", autoComplete: "name" }]}
        />
        <p className="mt-3 text-xs text-plum-soft">Tải ảnh đại diện sẽ có khi Storage được kết nối ở Đợt 2.</p>
      </Card>
    </div>
  );
}
