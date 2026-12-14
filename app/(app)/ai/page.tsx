import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { TutorForm, DraftForm, LessonPlanForm, DocumentAnalysisForm } from "@/components/ai/AiForms";
import { hasRoleAtLeast } from "@/modules/access/roles";
import { getAiConfig } from "@/modules/ai/gateway";

export const metadata: Metadata = { title: "AI Studio" };

export default async function AiPage() {
  const user = await requireUser();
  const supabase = await createClient();
  if (!supabase) return <StatusBanner level="warning" title="Chưa kết nối cơ sở dữ liệu">Cần cấu hình Supabase. Xem README.</StatusBanner>;

  const configured = getAiConfig() !== null;
  const [{ data }, { data: textDocuments }] = await Promise.all([
    supabase.rpc("ai_status"),
    supabase.from("documents").select("id, title").eq("owner_id", user.id).is("deleted_at", null).neq("extracted_text", "").order("created_at", { ascending: false }).limit(30),
  ]);
  const st = (data ?? { enabled: false, hourly_limit: 20, used_last_hour: 0 }) as { enabled: boolean; hourly_limit: number; used_last_hour: number };
  const ready = configured && st.enabled;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-extrabold">AI Studio</h1>
        <p className="text-sm text-plum-soft">Trợ lý chỉ đưa ra gợi ý để bạn đọc. AI không tự thay đổi dữ liệu của bạn.</p>
      </header>

      {!configured && (
        <StatusBanner level="warning" title="Chưa cấu hình nhà cung cấp AI">
          Quản trị viên cần đặt <code>AI_BASE_URL</code> và <code>AI_MODEL</code> trên máy chủ. Có thể dùng mô hình chạy cục bộ (Ollama) hoặc dịch vụ có gói miễn phí. Xem README.
        </StatusBanner>
      )}
      {configured && !st.enabled && (
        <StatusBanner level="info" title="Tính năng AI đang tắt">
          Super Admin cần bật <code>ai.enabled</code> trong cài đặt hệ thống. Mặc định tắt để không phát sinh chi phí ngoài ý muốn.
        </StatusBanner>
      )}
      {ready && (
        <p className="text-xs text-plum-soft">
          Đã dùng {st.used_last_hour}/{st.hourly_limit} lượt trong giờ qua. Nội dung câu hỏi được gửi tới nhà cung cấp AI đã cấu hình; đừng nhập thông tin cá nhân nhạy cảm. Hệ thống không lưu nội dung hội thoại, chỉ lưu số lượt dùng.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle>Gia sư AI</CardTitle>
          <div className="mt-3">{ready ? <TutorForm /> : <p className="text-sm text-plum-soft">Chưa sẵn sàng.</p>}</div>
        </Card>
        {hasRoleAtLeast(user.role, "teacher") && <>
          <Card><CardTitle>Soạn nháp câu hỏi trắc nghiệm</CardTitle><div className="mt-3">{ready ? <DraftForm /> : <p className="text-sm text-plum-soft">Chưa sẵn sàng.</p>}</div></Card>
          <Card><CardTitle>Thiết kế kế hoạch bài giảng</CardTitle><div className="mt-3">{ready ? <LessonPlanForm /> : <p className="text-sm text-plum-soft">Chưa sẵn sàng.</p>}</div></Card>
        </>}
        <Card><CardTitle>Phân tích tài liệu cá nhân</CardTitle><div className="mt-3">{ready ? <DocumentAnalysisForm documents={textDocuments ?? []} /> : <p className="text-sm text-plum-soft">Chưa sẵn sàng.</p>}</div></Card>
      </div>
      <p className="text-xs text-plum-soft">
        Phân tích tài liệu hiện chỉ hỗ trợ văn bản TXT/CSV đã tải lên qua EDUVERSE; PDF/Word cần bộ trích xuất riêng. Kế hoạch bài giảng và câu hỏi do AI tạo chỉ là bản nháp, không tự ghi vào khóa học/ngân hàng câu hỏi. Chấm tự luận tự động, hội thoại streaming và lịch sử hội thoại chưa được tích hợp.
      </p>
    </div>
  );
}
