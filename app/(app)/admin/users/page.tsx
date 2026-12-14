import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, StatusBanner } from "@/components/ui/Card";
import { UserAccessForm } from "@/components/admin/UserAccessForm";
import { isRole } from "@/modules/access/roles";

export const metadata: Metadata = { title: "Quản lý người dùng" };

export default async function UsersPage() {
  const me = await requireUser("admin");
  const supabase = await createClient();
  const { data, error } = supabase
    ? await supabase
        .from("profiles")
        .select("id, full_name, role, status, created_at")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(200)
    : { data: null, error: null };

  return (
    <div className="flex flex-col gap-5">
      <header>
        <Link href="/admin" className="text-sm font-bold text-accent-dark underline">
          ← Quản trị
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">Quản lý người dùng</h1>
        <p className="text-sm text-plum-soft">
          Bạn không thể đổi quyền của chính mình. Chỉ Super Admin được thay đổi vai trò quản trị. Mọi thay đổi được ghi vào nhật ký.
        </p>
      </header>

      {error && <StatusBanner level="danger" title="Không tải được danh sách người dùng." />}

      <Card className="p-0 sm:p-0">
        {data && data.length > 0 ? (
          <ul className="divide-y divide-blush/60">
            {data.map((u) => {
              const role = isRole(u.role) ? u.role : "student";
              const self = u.id === me.id;
              return (
                <li key={u.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-bold">
                      {u.full_name || "(chưa đặt tên)"} {self && <span className="text-xs text-plum-soft">· bạn</span>}
                    </p>
                    <p className="text-xs text-plum-soft">
                      Tham gia {new Date(u.created_at).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                    </p>
                  </div>
                  <UserAccessForm userId={u.id} role={role} status={u.status} disabled={self} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="p-5 text-sm text-plum-soft">Chưa có người dùng nào.</p>
        )}
      </Card>
    </div>
  );
}
