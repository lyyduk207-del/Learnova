import Link from "next/link";
import type { Metadata } from "next";
import { Users, ScrollText, Settings2, Database, Bug } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { hasRoleAtLeast } from "@/modules/access/roles";

export const metadata: Metadata = { title: "Quản trị" };

export default async function AdminPage() {
  const user = await requireUser("admin"); // kiểm tra phía máy chủ
  const supabase = await createClient();

  const [{ count: totalUsers }, { count: lockedUsers }, { data: logs }] = supabase
    ? await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }).is("deleted_at", null),
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "locked"),
        supabase
          .from("audit_logs")
          .select("id, action, entity_type, created_at")
          .order("created_at", { ascending: false })
          .limit(8),
      ])
    : [{ count: null }, { count: null }, { data: null }];

  const isSuper = hasRoleAtLeast(user.role, "super_admin");

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-extrabold">{isSuper ? "Bảng điều khiển Super Admin" : "Bảng điều khiển quản trị"}</h1>
        <p className="text-sm text-plum-soft">Số liệu lấy trực tiếp từ cơ sở dữ liệu.</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-sm text-plum-soft">Tổng người dùng</p>
          <p className="mt-1 text-3xl font-extrabold">{totalUsers ?? "—"}</p>
        </Card>
        <Card>
          <p className="text-sm text-plum-soft">Tài khoản bị khóa</p>
          <p className="mt-1 text-3xl font-extrabold">{lockedUsers ?? "—"}</p>
        </Card>
        <Card>
          <p className="text-sm text-plum-soft">Phân hệ đã mở</p>
          <p className="mt-1 text-3xl font-extrabold">Đợt 1</p>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle>Nhật ký hoạt động gần đây</CardTitle>
          {logs && logs.length > 0 ? (
            <ul className="mt-3 divide-y divide-blush/60 text-sm">
              {logs.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="font-semibold">{l.action}</span>
                  <time className="text-xs text-plum-soft" dateTime={l.created_at}>
                    {new Date(l.created_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-plum-soft">Chưa có hoạt động nào được ghi nhận.</p>
          )}
        </Card>

        <Card>
          <CardTitle>Quản lý</CardTitle>
          <ul className="mt-3 flex flex-col gap-2 text-sm font-semibold">
            <li>
              <Link href="/admin/users" className="ev-press flex items-center gap-2 rounded-xl bg-cream px-3 py-2 hover:bg-mauve">
                <Users className="size-4" /> Người dùng
              </Link>
            </li>
            <li>
              <Link href="/admin/audit" className="ev-press flex items-center gap-2 rounded-xl bg-cream px-3 py-2 hover:bg-mauve">
                <ScrollText className="size-4" /> Nhật ký hoạt động
              </Link>
            </li>
            <li>
              <Link href="/admin/errors" className="ev-press flex items-center gap-2 rounded-xl bg-cream px-3 py-2 hover:bg-mauve">
                <Bug className="size-4" /> Nhật ký lỗi
              </Link>
            </li>
            {isSuper && <li>
              <Link href="/admin/settings" className="ev-press flex items-center gap-2 rounded-xl bg-cream px-3 py-2 hover:bg-mauve">
                <Settings2 className="size-4" /> Cài đặt hệ thống
              </Link>
            </li>}
            <li className="flex items-center gap-2 rounded-xl bg-cream px-3 py-2">
              <Database className="size-4" /> Sao lưu <span className="ml-auto text-xs text-plum-soft">Đợt 4</span>
            </li>
          </ul>
        </Card>
      </div>

      <StatusBanner level="info" title="Cấp quyền Super Admin">
        Tài khoản đầu tiên cần được nâng thành Super Admin bằng SQL (xem README). Người dùng không thể tự nâng quyền; việc đổi
        vai trò bị chặn bởi trigger trong database và được ghi vào nhật ký.{" "}
        <Link href="/dashboard" className="font-bold underline">
          Về trang chủ
        </Link>
      </StatusBanner>
    </div>
  );
}
