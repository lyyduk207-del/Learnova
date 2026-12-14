import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { SubmitFeedbackForm, TriageForm } from "@/components/feedback/FeedbackForms";
import { AttachmentList, type AttachmentRow } from "@/components/attachments/AttachmentList";
import { hasRoleAtLeast } from "@/modules/access/roles";
import { KIND_LABEL, STATUS_LABEL } from "@/modules/feedback/labels";

export const metadata: Metadata = { title: "Góp ý và báo lỗi" };

type Row = { id: string; full_name?: string; kind: keyof typeof KIND_LABEL; title: string; body: string; page_url: string | null; status: keyof typeof STATUS_LABEL; admin_note: string | null; created_at: string };
const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function FeedbackPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const isAdmin = hasRoleAtLeast(user.role, "admin");
  if (!supabase) return <StatusBanner level="warning" title="Chưa kết nối cơ sở dữ liệu">Cần cấu hình Supabase để gửi báo cáo. Xem README.</StatusBanner>;

  const { data } = isAdmin
    ? await supabase.rpc("list_feedback_admin")
    : await supabase
        .from("feedback_reports")
        .select("id, kind, title, body, page_url, status, admin_note, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
  const rows = (data ?? []) as Row[];
  const { data: fileRows } = rows.length
    ? await supabase.from("feedback_files").select("id, report_id, file_name, size_bytes").in("report_id", rows.map((r) => r.id)).order("created_at")
    : { data: [] as (AttachmentRow & { report_id: string })[] };
  const filesByReport = new Map<string, AttachmentRow[]>();
  for (const f of fileRows ?? []) filesByReport.set(f.report_id, [...(filesByReport.get(f.report_id) ?? []), f]);

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-extrabold">Góp ý và báo lỗi</h1>
        <p className="text-sm text-plum-soft">Cho chúng tôi biết điều gì chưa ổn hoặc bạn muốn có thêm gì.</p>
      </header>
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2 lg:self-start">
          <CardTitle>Gửi báo cáo mới</CardTitle>
          <div className="mt-3">
            <SubmitFeedbackForm />
          </div>
        </Card>
        <section className="flex flex-col gap-3 lg:col-span-3" aria-labelledby="list">
          <h2 id="list" className="text-lg font-extrabold">
            {isAdmin ? `Tất cả báo cáo (${rows.length})` : "Báo cáo của bạn"}
          </h2>
          {rows.length === 0 && <p className="text-sm text-plum-soft">Chưa có báo cáo nào.</p>}
          {rows.map((r) => (
            <Card key={r.id} className="!p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-mauve px-3 py-1 text-xs font-bold">{KIND_LABEL[r.kind]}</span>
                <span className="rounded-full bg-pink px-3 py-1 text-xs font-bold">{STATUS_LABEL[r.status]}</span>
                <span className="text-xs text-plum-soft">{fmt(r.created_at)}</span>
              </div>
              <p className="mt-2 font-extrabold">{r.title}</p>
              {isAdmin && r.full_name && <p className="text-xs text-plum-soft">Người gửi: {r.full_name}</p>}
              <p className="mt-1 whitespace-pre-wrap text-sm">{r.body}</p>
              {r.page_url && <p className="mt-1 text-xs text-plum-soft">Trang: {r.page_url}</p>}
              {/* Người gửi xóa được tệp của mình; quản trị viên chỉ xem/tải. */}
              <AttachmentList files={filesByReport.get(r.id) ?? []} kind="feedback" canRemove={!isAdmin} back="/feedback" />
              {!isAdmin && r.admin_note && (
                <p className="mt-2 rounded-2xl bg-cream p-3 text-sm">
                  <b>Phản hồi: </b>
                  {r.admin_note}
                </p>
              )}
              {isAdmin && (
                <div className="mt-3 border-t border-blush/50 pt-3">
                  <TriageForm id={r.id} status={r.status} note={r.admin_note} />
                </div>
              )}
            </Card>
          ))}
        </section>
      </div>
    </div>
  );
}
