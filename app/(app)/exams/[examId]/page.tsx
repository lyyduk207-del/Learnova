import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { Button, LinkButton } from "@/components/ui/Button";
import { ExamStatusForm, RandomQuestionsForm } from "@/components/exams/ExamForms";
import { addExamQuestionAction, removeExamQuestionAction, startAttemptAction } from "@/modules/exams/actions";
import { LEVEL_LABEL, TYPE_LABEL, formatScore, type Level, type QuestionType } from "@/modules/exams/questions";

export const metadata: Metadata = { title: "Đề thi" };

const STATUS_LABEL: Record<string, string> = { draft: "Bản nháp", published: "Đang mở", closed: "Đã đóng" };
const REVEAL_LABEL: Record<string, string> = {
  after_submit: "ngay sau khi nộp bài",
  after_close: "sau khi đề thi đóng",
  never: "không công bố (chỉ xem điểm)",
};

type EQ = { question_id: string; position: number; points: number; questions: { content: string; type: string; cognitive_level: string } | null };

export default async function ExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser();
  const { examId } = await params;
  const { error: startError } = await searchParams;
  if (!z.string().uuid().safeParse(examId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();

  const { data: exam } = await supabase
    .from("exams")
    .select("id, title, description, status, duration_minutes, max_attempts, reveal, shuffle_questions, shuffle_options, owner_id")
    .eq("id", examId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!exam) notFound();

  const isManager = exam.owner_id === user.id || user.role === "admin" || user.role === "super_admin";

  const { data: myAttempts } = await supabase
    .from("exam_attempts")
    .select("id, attempt_no, status, score, max_score, pending_manual, submitted_at, deadline_at")
    .eq("exam_id", examId)
    .eq("user_id", user.id)
    .order("attempt_no", { ascending: false });

  const header = (
    <header>
      <Link href="/exams" className="text-sm font-bold text-accent-dark underline">
        ← Trung tâm khảo thí
      </Link>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold">{exam.title}</h1>
        <span className="rounded-full bg-mauve px-3 py-1 text-xs font-bold">{STATUS_LABEL[exam.status]}</span>
      </div>
      {exam.description && <p className="mt-2 max-w-2xl whitespace-pre-line text-sm text-plum-soft">{exam.description}</p>}
      <p className="mt-2 text-xs text-plum-soft">
        {exam.duration_minutes} phút · tối đa {exam.max_attempts} lượt · công bố đáp án {REVEAL_LABEL[exam.reveal]}
      </p>
    </header>
  );

  const attemptsList = (myAttempts ?? []).length > 0 && (
    <Card>
      <CardTitle>Các lượt làm của bạn</CardTitle>
      <ul className="mt-3 flex flex-col gap-2 text-sm">
        {(myAttempts ?? []).map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Lượt {a.attempt_no} ·{" "}
              {a.status === "in_progress"
                ? "đang làm"
                : a.pending_manual > 0
                  ? "chờ chấm tự luận"
                  : `${formatScore(a.score)}/${formatScore(a.max_score)} điểm`}
            </span>
            <Link
              className="font-bold text-accent-dark underline"
              href={a.status === "in_progress" ? `/exams/${examId}/take/${a.id}` : `/exams/${examId}/result/${a.id}`}
            >
              {a.status === "in_progress" ? "Tiếp tục làm" : "Xem kết quả"}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );

  /* -------- Học viên (hoặc người quản lý muốn thử làm) -------- */
  const hasOpen = (myAttempts ?? []).some((a) => a.status === "in_progress");
  const usedUp = (myAttempts ?? []).length >= exam.max_attempts && !hasOpen;
  const canStart = exam.status === "published" && !usedUp;

  const startCard = (
    <Card tone="pink">
      <CardTitle>{isManager ? "Làm thử đề thi" : "Làm bài"}</CardTitle>
      {startError && (
        <div className="mt-3">
          <StatusBanner level="danger" title={startError} />
        </div>
      )}
      <ul className="mt-3 list-disc pl-5 text-sm">
        <li>Đồng hồ bắt đầu chạy ngay khi bạn bấm bắt đầu và tính theo giờ của máy chủ.</li>
        <li>Câu trả lời được lưu tự động. Hết giờ, bài sẽ được nộp tự động.</li>
        <li>Hệ thống ghi lại số lần bạn rời khỏi trang để giáo viên tham khảo.</li>
      </ul>
      <form action={startAttemptAction} className="mt-4">
        <input type="hidden" name="examId" value={examId} />
        <Button type="submit" disabled={!canStart}>
          {hasOpen ? "Tiếp tục bài đang làm" : "Bắt đầu làm bài"}
        </Button>
      </form>
      {exam.status !== "published" && <p className="mt-2 text-xs text-plum-soft">Đề thi hiện không mở nên chưa thể làm bài.</p>}
      {usedUp && exam.status === "published" && <p className="mt-2 text-xs text-plum-soft">Bạn đã dùng hết số lượt làm bài.</p>}
    </Card>
  );

  if (!isManager) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        {startCard}
        {attemptsList}
      </div>
    );
  }

  /* ------------------------------ Người quản lý ------------------------------ */
  const { data: eqRaw } = await supabase
    .from("exam_questions")
    .select("question_id, position, points, questions(content, type, cognitive_level)")
    .eq("exam_id", examId)
    .order("position");
  const eq = (eqRaw ?? []) as unknown as EQ[];
  const inExam = new Set(eq.map((x) => x.question_id));
  const totalPoints = eq.reduce((s, x) => s + Number(x.points), 0);
  const isDraft = exam.status === "draft";

  const [{ data: banks }, { data: pool }] = isDraft
    ? await Promise.all([
        supabase.from("question_banks").select("id, title").is("deleted_at", null).order("title").limit(100),
        supabase
          .from("questions")
          .select("id, content, type, cognitive_level, points, bank_id")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(300),
      ])
    : [{ data: [] }, { data: [] }];
  const available = (pool ?? []).filter((q) => !inExam.has(q.id));

  return (
    <div className="flex flex-col gap-5">
      {header}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardTitle>
              Câu hỏi trong đề ({eq.length} câu · {formatScore(totalPoints)} điểm)
            </CardTitle>
            {eq.length === 0 ? (
              <p className="mt-3 text-sm text-plum-soft">Đề thi chưa có câu hỏi.</p>
            ) : (
              <ol className="mt-3 flex flex-col gap-2">
                {eq.map((x, i) => (
                  <li key={x.question_id} className="flex items-start justify-between gap-3 rounded-2xl bg-cream p-3">
                    <div className="min-w-0">
                      <p className="line-clamp-2 whitespace-pre-wrap text-sm font-semibold">
                        {i + 1}. {x.questions?.content}
                      </p>
                      <p className="text-xs text-plum-soft">
                        {TYPE_LABEL[x.questions?.type as QuestionType]} · {LEVEL_LABEL[x.questions?.cognitive_level as Level]} · {x.points} điểm
                      </p>
                    </div>
                    {isDraft && (
                      <form action={removeExamQuestionAction}>
                        <input type="hidden" name="examId" value={examId} />
                        <input type="hidden" name="questionId" value={x.question_id} />
                        <button type="submit" className="min-h-11 rounded-xl px-3 text-xs font-bold text-danger hover:bg-red-50">
                          Bỏ
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {!isDraft && <p className="mt-3 text-xs text-plum-soft">Đề đã xuất bản nên không thể thay đổi danh sách câu hỏi. Hãy chuyển về bản nháp nếu chưa có ai làm bài.</p>}
          </Card>

          {isDraft && (
            <Card>
              <CardTitle>Thêm câu hỏi từ ngân hàng</CardTitle>
              {available.length === 0 ? (
                <p className="mt-3 text-sm text-plum-soft">Không còn câu hỏi nào để thêm. Hãy tạo câu hỏi trong một ngân hàng trước.</p>
              ) : (
                <ul className="mt-3 flex max-h-96 flex-col gap-2 overflow-y-auto">
                  {available.map((q) => (
                    <li key={q.id} className="flex items-center justify-between gap-3 rounded-2xl bg-cream p-3">
                      <div className="min-w-0">
                        <p className="line-clamp-2 whitespace-pre-wrap text-sm">{q.content}</p>
                        <p className="text-xs text-plum-soft">
                          {TYPE_LABEL[q.type as QuestionType]} · {LEVEL_LABEL[q.cognitive_level as Level]}
                        </p>
                      </div>
                      <form action={addExamQuestionAction} className="flex shrink-0 items-center gap-2">
                        <input type="hidden" name="examId" value={examId} />
                        <input type="hidden" name="questionId" value={q.id} />
                        <input
                          name="points"
                          type="number"
                          min={0.25}
                          max={100}
                          step={0.25}
                          defaultValue={q.points}
                          aria-label="Điểm"
                          className="min-h-11 w-20 rounded-xl border-2 border-blush bg-white px-2 text-sm"
                        />
                        <Button type="submit" variant="secondary">
                          Thêm
                        </Button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card tone="pink">
            <CardTitle>Trạng thái đề thi</CardTitle>
            <div className="mt-3">
              <ExamStatusForm examId={examId} status={exam.status} questionCount={eq.length} />
            </div>
          </Card>
          {isDraft && (
            <Card>
              <CardTitle>Thêm ngẫu nhiên</CardTitle>
              <div className="mt-3">
                <RandomQuestionsForm examId={examId} banks={banks ?? []} />
              </div>
            </Card>
          )}
          <Card>
            <CardTitle>Chấm bài và kết quả</CardTitle>
            <p className="mt-2 text-sm text-plum-soft">Xem danh sách lượt làm, chấm câu tự luận và xem số lần rời trang.</p>
            <div className="mt-3">
              <LinkButton href={`/exams/${examId}/grade`} variant="secondary">
                Mở bảng chấm bài
              </LinkButton>
            </div>
          </Card>
        </div>
      </div>

      {exam.status === "published" && startCard}
      {attemptsList}
    </div>
  );
}
