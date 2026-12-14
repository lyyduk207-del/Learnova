import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { SystemSettingForm } from "@/components/admin/SystemSettingForm";

export const metadata: Metadata = { title: "Cài đặt hệ thống" };
const definitions = [
  { key: "registration.open", label: "Cho phép đăng ký", description: "Tắt thì không ai tạo được tài khoản mới (bị chặn ở cơ sở dữ liệu, kể cả khi gọi thẳng API). Người đang có tài khoản không bị ảnh hưởng.", kind: "toggle" as const },
  { key: "ai.enabled", label: "Bật tính năng AI", description: "Công tắc tổng. Chỉ bật khi nhà cung cấp AI đã được cấu hình và có ngân sách phù hợp.", kind: "toggle" as const },
  { key: "ai.paid_services_allowed", label: "Cho phép dịch vụ AI trả phí", description: "Khi máy chủ có AI_API_KEY (thường là dịch vụ tính phí), AI chỉ chạy nếu bật mục này. Nhà cung cấp không cần khóa (ví dụ Ollama cục bộ) không bị ảnh hưởng.", kind: "toggle" as const },
  { key: "upload.max_mb", label: "Dung lượng tải lên tối đa (MB)", description: "Từ 1 đến 25 MB mỗi tệp. 25 MB là trần cứng của kho lưu trữ nên chỉ hạ thấp được, không nâng lên.", kind: "number" as const },
] as const;

export default async function AdminSettingsPage() {
  await requireUser("super_admin");
  const supabase = await createClient();
  const { data, error } = supabase ? await supabase.from("system_settings").select("key,value,description,updated_at").in("key", definitions.map(x => x.key)) : { data: null, error: null };
  const map = new Map((data ?? []).map(row => [row.key, row] as const));
  return <div className="flex flex-col gap-5">
    <header><Link href="/admin" className="text-sm font-bold text-accent-dark underline">← Quản trị</Link><h1 className="mt-1 text-2xl font-extrabold">Cài đặt hệ thống</h1><p className="text-sm text-plum-soft">Các thay đổi chỉ dành cho Super Admin và được lưu trong Supabase.</p></header>
    {error && <StatusBanner level="danger" title="Không đọc được cài đặt">Kiểm tra migration nền tảng và chính sách RLS.</StatusBanner>}
    {!supabase && <StatusBanner level="warning" title="Supabase chưa kết nối">Đây là trang quản trị thật; cần cấu hình Supabase để đọc và lưu dữ liệu.</StatusBanner>}
    <Card><CardTitle>Cấu hình vận hành</CardTitle><div className="mt-4 flex flex-col gap-3">{definitions.map(def => {
      const row = map.get(def.key);
      const value = row?.value;
      const normalized = def.kind === "toggle" ? value === true || value === "true" : Number(value ?? 25);
      return <SystemSettingForm key={def.key} settingKey={def.key} value={normalized} label={def.label} description={row?.description ?? def.description} kind={def.kind} />;
    })}</div></Card>
    <StatusBanner level="warning" title="Lưu ý an toàn">Tắt AI không thay thế việc gỡ khóa API hoặc đặt hạn mức ở nhà cung cấp. Không nhập API key vào các trường cài đặt này.</StatusBanner>
  </div>;
}
