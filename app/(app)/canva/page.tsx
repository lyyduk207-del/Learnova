import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { OutlineForm } from "@/components/slides/OutlineForm";

export const metadata: Metadata = { title: "Canva Studio" };

export default async function CanvaPage() {
  await requireUser("teacher");
  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-extrabold">Canva Studio</h1>
        <p className="text-sm text-plum-soft">Biến dàn ý thành bộ slide để trình chiếu hoặc chỉnh tiếp ở công cụ thiết kế khác.</p>
      </header>
      <StatusBanner level="info" title="Chưa kết nối tài khoản Canva">
        Hiện tính năng tạo tệp <b>.pptx</b> trực tiếp (không cần tài khoản nào). Mở tệp bằng PowerPoint, Google Slides, hoặc nhập vào Canva. Kết nối Canva bằng OAuth cần đăng ký ứng dụng Canva Connect và chưa được làm.
      </StatusBanner>
      <Card>
        <CardTitle>Tạo bộ slide từ dàn ý</CardTitle>
        <div className="mt-3">
          <OutlineForm />
        </div>
      </Card>
      <p className="text-xs text-plum-soft">Chưa có: chèn hình ảnh, biểu đồ, công thức toán; chọn mẫu giao diện khác; lưu lịch sử bộ slide; nhập dàn ý từ tài liệu trong Thư viện.</p>
    </div>
  );
}
