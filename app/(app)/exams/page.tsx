import Link from "next/link";
import type { Metadata } from "next";
import { ClipboardCheck, Library } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { Mascot } from "@/components/ui/Mascot";
import { CreateBankForm, CreateExamForm } from "@/components/exams/ExamForms";
import { hasRoleAtLeast } from "@/modules/access/roles";
import { formatScore } from "@/modules/exams/questions";

export const metadata: Metadata = { title: "Trung tâm khảo thí" };

const STATUS_LABEL: Record<string, string> = { draft: "Bản nháp", published: "Đang mở", closed: "Đã đóng" };

export default async function ExamsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const isTeacher = hasRoleAtLeast(user.role, "teacher");

  if (!supabase) {
    return (
      <StatusBanner level="warning" title="Chưa kết nối cơ sở dữ liệu">
        Cần cấu hình Supabase để dùng khảo thí. Xem README.
      </StatusBanner>
    );
  }

  const [{ data: exams, error }, { data: attempts }, { data: banks }] = await Promise.all([
    supabase
      .from("exams")
      .select("id, title, status, duration_minutes, max_attempts, owner_id, created_at")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("exam_attempts")
      .select("id, exam_id, status, score, max_score, pending_manual, attempt_no")
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(200),
    isTeacher
      ? supabase.from("question_banks").select("id, title").is("deleted_at", null).order("created_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);

  const attemptsByExam = new Map<string, NonNullable<typeof attempts>>();
  for (const a of attempts ?? []) attemptsByExam.set(a.exam_id, [...(attemptsByExam.get(a.exam_id) ?? []), a]);

  const mine = (exams ?? []).filter((e) => e.owner_id === user.id);
  const open = (exams ?? []).filter((e) => e.owner_id !== user.id && e.status !== "draft");

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold">Trung tâm khảo thí</h1>
        <p className="text-sm text-plum-soft">Làm bài thi trực tuyến, xem kết quả và quản lý đề thi.</p>
      </header>

      {error && <StatusBanner level="danger" title="Không tải được danh sách đề thi." />}

      <section aria-labelledby="open" className="flex flex-col gap-3">
        <h2 id="open" className="text-lg font-extrabold">
          Đề thi dành cho bạn
        </h2>
        {open.length === 0 ? (
          <Card tone="pink" className="flex items-center gap-4">
            <Mascot size={72} mood="thinking" />
            <p className="text-sm">Hiện chưa có đề thi nào đang mở.</p>
          </Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {open.map((e) => {
              const mineAttempts = attemptsByExam.get(e.id) ?? [];
              const inProgress = mineAttempts.find((a) => a.status === "in_progress");
              const last = mineAttempts.find((a) => a.status === "submitted");
              return (
                <li key={e.id}>
                  <Link href={`/exams/${e.id}`} className="block">
                    <Card className="ev-press hover:bg-pink/40">
                      <p className="flex items-center gap-2 font-extrabold">
                        <ClipboardCheck className="size-4" aria-hidden /> {e.title}
                      </p>
                      <p className="mt-1 text-xs text-plum-soft">
                        {e.duration_minutes} phút · tối đa {e.max_attempts} lượt · {STATUS_LABEL[e.status]}
                      </p>
                      {inProgress && <p className="mt-2 text-sm font-bold text-warning">Đang làm dở — bấm để tiếp tục</p>}
                      {!inProgress && last && (
                        <p className="mt-2 text-sm">
                          Lần gần nhất: {last.pending_manual > 0 ? "đang chờ chấm tự luận" : `${formatScore(last.score)}/${formatScore(last.max_score)} điểm`}
                        </p>
                      )}
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {isTeacher && (
        <>
          <section aria-labelledby="mine-exams" className="flex flex-col gap-3">
            <h2 id="mine-exams" className="text-lg font-extrabold">
              Đề thi của tôi
            </h2>
            {mine.length === 0 ? (
              <p className="text-sm text-plum-soft">Bạn chưa tạo đề thi nào.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {mine.map((e) => (
                  <li key={e.id}>
                    <Link href={`/exams/${e.id}`} className="block">
                      <Card className="ev-press hover:bg-pink/40">
                        <p className="font-extrabold">{e.title}</p>
                        <p className="mt-1 text-xs text-plum-soft">
                          {STATUS_LABEL[e.status]} · {e.duration_minutes} phút
                        </p>
                      </Card>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardTitle>Tạo đề thi mới</CardTitle>
              <div className="mt-3">
                <CreateExamForm />
              </div>
            </Card>
            <div className="flex flex-col gap-5">
              <Card>
                <CardTitle>Ngân hàng câu hỏi</CardTitle>
                <ul className="mt-3 flex flex-col gap-2">
                  {(banks ?? []).length === 0 && <li className="text-sm text-plum-soft">Chưa có ngân hàng nào.</li>}
                  {(banks ?? []).map((b) => (
                    <li key={b.id}>
                      <Link href={`/exams/banks/${b.id}`} className="inline-flex items-center gap-2 text-sm font-bold text-accent-dark underline">
                        <Library className="size-4" aria-hidden /> {b.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
              <Card>
                <CardTitle>Tạo ngân hàng mới</CardTitle>
                <div className="mt-3">
                  <CreateBankForm />
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
