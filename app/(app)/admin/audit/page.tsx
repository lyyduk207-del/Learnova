import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Nhật ký hoạt động" };
const labels: Record<string, string> = {
  "profile.privilege_changed": "Thay đổi quyền hoặc trạng thái tài khoản",
  "auth.login": "Đăng nhập",
  "library.upload": "Tải tài liệu lên",
  "exam.created": "Tạo bài thi",
  "system.setting_updated": "Cập nhật cài đặt hệ thống",
};

export default async function AuditPage() {
  await requireUser("admin");
  const supabase = await createClient();
  const { data, error } = supabase ? await supabase.from("audit_logs").select("id,actor_id,action,entity_type,entity_id,metadata,created_at").order("created_at", { ascending: false }).limit(100) : { data: null, error: null };
  return <div className="flex flex-col gap-5">
    <header><Link href="/admin" className="text-sm font-bold text-accent-dark underline">← Quản trị</Link><h1 className="mt-1 text-2xl font-extrabold">Nhật ký hoạt động</h1><p className="text-sm text-plum-soft">100 sự kiện gần nhất. Nhật ký được thiết kế theo hướng chỉ ghi thêm, không sửa/xóa qua API.</p></header>
    {error && <StatusBanner level="danger" title="Không tải được nhật ký">Kiểm tra bảng audit_logs và chính sách RLS.</StatusBanner>}
    <Card><CardTitle>Sự kiện gần đây</CardTitle>{data?.length ? <ol className="mt-3 divide-y divide-blush/60">{data.map(item => <li key={item.id} className="py-3"><div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between"><p className="font-bold">{labels[item.action] ?? item.action}</p><time className="text-xs text-plum-soft" dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</time></div><p className="mt-1 break-all text-xs text-plum-soft">{item.entity_type ? `${item.entity_type}${item.entity_id ? ` · ${item.entity_id}` : ""}` : "Sự kiện hệ thống"} · Người thực hiện: {item.actor_id ?? "Hệ thống"}</p>{item.metadata && Object.keys(item.metadata as object).length > 0 && <pre className="mt-2 overflow-x-auto rounded-xl bg-cream p-2 text-xs">{JSON.stringify(item.metadata, null, 2)}</pre>}</li>)}</ol> : <p className="mt-3 text-sm text-plum-soft">{supabase ? "Chưa có sự kiện nào được ghi nhận." : "Chưa kết nối Supabase."}</p>}</Card>
  </div>;
}
