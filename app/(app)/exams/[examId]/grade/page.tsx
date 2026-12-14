import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { GradeEssayForm } from "@/components/exams/ExamForms";
import { formatScore } from "@/modules/exams/questions";

export const metadata: Metadata = { title: "Chấm bài" };

type Row = {
  attempt_id: string;
  user_id: string;
  full_name: string;
  attempt_no: number;
  status: string;
  score: number | null;
  max_score: number;
  pending_manual: number;
  started_at: string;
  submitted_at: string | null;
  events: number;
};
type Item = { question_id: string; position: number; content: string; qtype: string; max_points: number; attempts: number; avg_ratio: number | null; discrimination: number | null };
type Essay = { question_id: string; content: string; max_points: number; answer_text: string | null; awarded: number | null; comment: string | null };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—");

export default async function GradePage({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  await requireUser("teacher");
  const { examId } = await params;
  const { attempt } = await searchParams;
  if (!z.string().uuid().safeParse(examId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();

  const { data: exam } = await supabase.from("exams").select("id, title").eq("id", examId).is("deleted_at", null).maybeSingle();
  if (!exam) notFound();

  // Hàm kiểm tra quyền quản lý đề ở phía database; người không có quyền sẽ nhận lỗi.
  const { data, error } = await supabase.rpc("list_exam_attempts", { p_exam_id: examId });
  if (error) notFound();
  const rows = (data ?? []) as Row[];

  const selected = attempt && z.string().uuid().safeParse(attempt).success ? rows.find((r) => r.attempt_id === attempt) : undefined;
  let essays: Essay[] = [];
  if (selected && selected.status === "submitted") {
    const res = await supabase.rpc("get_attempt_essays", { p_attempt_id: selected.attempt_id });
    essays = (res.data ?? []) as Essay[];
  }

  const { data: itemData } = await supabase.rpc("exam_item_analysis", { p_exam_id: examId });
  const items = (itemData ?? []) as Item[];
  const submitted = rows.filter((r) => r.status === "submitted");
  const scored = submitted.filter((r) => r.score !== null && r.pending_manual === 0);
  const avg = scored.length ? scored.reduce((s, r) => s + Number(r.score), 0) / scored.length : null;
  const pendingTotal = rows.reduce((s, r) => s + r.pending_manual, 0);

  return (
    <div className="flex flex-col gap-5">
      <header>
        <Link href={`/exams/${examId}`} className="text-sm font-bold text-accent-dark underline">
          ← {exam.title}
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">Chấm bài và kết quả</h1>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card tone="pink">
          <p className="text-xs text-plum-soft">Lượt đã nộp</p>
          <p className="text-2xl font-extrabold">{submitted.length}</p>
        </Card>
        <Card tone="mauve">
          <p className="text-xs text-plum-soft">Điểm trung bình (đã chấm xong)</p>
          <p className="text-2xl font-extrabold">{avg === null ? "—" : formatScore(avg)}</p>
        </Card>
        <Card>
          <p className="text-xs text-plum-soft">Câu tự luận chờ chấm</p>
          <p className="text-2xl font-extrabold">{pendingTotal}</p>
        </Card>
      </div>

      <StatusBanner level="info" title="Về cột “Rời trang”">
        Đây là số lần trình duyệt báo học viên chuyển tab hoặc thoát toàn màn hình. Nó chỉ mang tính tham khảo (có thể do thông báo, mất mạng…), không phải bằng chứng gian lận.
      </StatusBanner>

      {rows.length === 0 ? (
        <Card>
          <p className="text-sm text-plum-soft">Chưa có ai làm bài.</p>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-card border-2 border-blush/70 bg-white">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-mauve text-xs">
              <tr>
                <th className="p-3">Học viên</th>
                <th className="p-3">Lượt</th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3">Điểm</th>
                <th className="p-3">Rời trang</th>
                <th className="p-3">Nộp lúc</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.attempt_id} className="border-t border-blush/50">
                  <td className="p-3 font-bold">{r.full_name}</td>
                  <td className="p-3">{r.attempt_no}</td>
                  <td className="p-3">{r.status === "in_progress" ? "Đang làm" : r.pending_manual > 0 ? `Chờ chấm (${r.pending_manual})` : "Đã chấm"}</td>
                  <td className="p-3">{r.status === "submitted" ? `${formatScore(r.score)}/${formatScore(r.max_score)}` : "—"}</td>
                  <td className="p-3">{r.events}</td>
                  <td className="p-3">{fmt(r.submitted_at)}</td>
                  <td className="p-3">
                    {r.status === "submitted" && (
                      <Link className="font-bold text-accent-dark underline" href={`/exams/${examId}/grade?attempt=${r.attempt_id}`}>
                        Xem / chấm
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && items[0].attempts > 0 && (
        <Card>
          <CardTitle>Phân tích từng câu hỏi</CardTitle>
          <p className="mt-1 text-xs text-plum-soft">
            Tính trên {items[0].attempts} lượt đã nộp và chấm xong. “Tỉ lệ đạt” thấp nghĩa là câu khó. “Độ phân biệt” so nhóm 27% điểm cao với nhóm 27% điểm thấp; gần 0 hoặc âm nghĩa là câu không phân biệt được học viên giỏi và yếu, nên xem lại. Cần ít nhất 10 lượt mới tính độ phân biệt. Đây là số liệu tham khảo, không thay thế đánh giá của giáo viên.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="bg-mauve text-xs">
                <tr><th className="p-2">Câu</th><th className="p-2">Nội dung</th><th className="p-2">Tỉ lệ đạt</th><th className="p-2">Độ phân biệt</th><th className="p-2">Gợi ý</th></tr>
              </thead>
              <tbody>
                {items.map((it) => {
                  const ratio = it.avg_ratio === null ? null : Number(it.avg_ratio);
                  const disc = it.discrimination === null ? null : Number(it.discrimination);
                  const hint = disc !== null && disc < 0.1 ? "Xem lại câu này" : ratio !== null && ratio < 0.3 ? "Rất khó" : ratio !== null && ratio > 0.9 ? "Rất dễ" : "";
                  return (
                    <tr key={it.question_id} className="border-t border-blush/50">
                      <td className="p-2 font-bold">{it.position}</td>
                      <td className="max-w-xs truncate p-2" title={it.content}>{it.content}</td>
                      <td className="p-2">{ratio === null ? "—" : `${Math.round(ratio * 100)}%`}</td>
                      <td className="p-2">{disc === null ? "—" : disc.toFixed(2)}</td>
                      <td className="p-2 text-xs font-bold text-accent-dark">{hint}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {selected && (
        <Card>
          <CardTitle>
            Bài của {selected.full_name} (lượt {selected.attempt_no})
          </CardTitle>
          {essays.length === 0 ? (
            <p className="mt-3 text-sm text-plum-soft">Đề này không có câu tự luận, hoặc bài này không có câu nào cần chấm tay.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-5">
              {essays.map((e) => (
                <li key={e.question_id} className="flex flex-col gap-2 border-t border-blush/50 pt-4 first:border-0 first:pt-0">
                  <p className="whitespace-pre-wrap text-sm font-bold">{e.content}</p>
                  <p className="whitespace-pre-wrap rounded-2xl bg-cream p-3 text-sm">{e.answer_text || <i>(để trống)</i>}</p>
                  <GradeEssayForm
                    examId={examId}
                    attemptId={selected.attempt_id}
                    questionId={e.question_id}
                    maxPoints={Number(e.max_points)}
                    awarded={e.awarded === null ? null : Number(e.awarded)}
                    comment={e.comment}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
