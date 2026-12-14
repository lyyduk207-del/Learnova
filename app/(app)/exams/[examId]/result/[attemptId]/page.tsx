import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2, XCircle } from "lucide-react";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, StatusBanner } from "@/components/ui/Card";
import { formatScore, TYPE_LABEL, type QuestionType } from "@/modules/exams/questions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Kết quả bài thi" };

type Opt = { id: string; text: string; chosen?: boolean; is_correct?: boolean };
type RQ = {
  id: string;
  type: QuestionType;
  content: string;
  points: number;
  your_answer: Record<string, unknown> | null;
  graded: boolean;
  options: Opt[];
  lefts: { id: string; text: string }[];
  rights: { id: string; text: string }[];
  awarded?: number | null;
  explanation?: string | null;
  grader_comment?: string | null;
  accepted?: string[];
};
type Result = {
  attempt: { id: string; exam_id: string; attempt_no: number; score: number | null; max_score: number; pending_manual: number };
  exam: { title: string; reveal: string; status: string };
  revealed: boolean;
  questions: RQ[];
};

export default async function ResultPage({ params }: { params: Promise<{ examId: string; attemptId: string }> }) {
  await requireUser("student");
  const { examId, attemptId } = await params;
  if (!z.string().uuid().safeParse(examId).success || !z.string().uuid().safeParse(attemptId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();

  // Máy chủ tự quyết định có trả đáp án đúng hay không (theo chế độ công bố của đề thi).
  const { data, error } = await supabase.rpc("get_attempt_result", { p_attempt_id: attemptId });
  if (error || !data) notFound();
  const r = data as Result;
  if (r.attempt.exam_id !== examId) notFound();

  return (
    <div className="flex flex-col gap-5">
      <header>
        <Link href={`/exams/${examId}`} className="text-sm font-bold text-accent-dark underline">
          ← {r.exam.title}
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">Kết quả lượt {r.attempt.attempt_no}</h1>
      </header>

      <Card tone="pink">
        <p className="text-sm text-plum-soft">Tổng điểm</p>
        <p className="text-4xl font-extrabold">
          {formatScore(r.attempt.score)}
          <span className="text-xl text-plum-soft"> / {formatScore(r.attempt.max_score)}</span>
        </p>
        {r.attempt.pending_manual > 0 && (
          <p className="mt-2 text-sm font-bold text-warning">
            Còn {r.attempt.pending_manual} câu tự luận đang chờ giáo viên chấm — điểm tổng sẽ cập nhật sau.
          </p>
        )}
      </Card>

      {!r.revealed && (
        <StatusBanner level="info" title="Đáp án đúng chưa được công bố">
          {r.exam.reveal === "after_close" ? "Đáp án sẽ hiện sau khi giáo viên đóng đề thi." : "Giáo viên đã chọn không công bố đáp án cho đề thi này."}
        </StatusBanner>
      )}

      <ol className="flex flex-col gap-3">
        {r.questions.map((q, i) => (
          <li key={q.id}>
            <Card className="!p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="whitespace-pre-wrap text-sm font-semibold">
                  {i + 1}. {q.content}
                </p>
                {r.revealed && q.awarded !== undefined && q.awarded !== null && (
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-bold",
                      Number(q.awarded) >= Number(q.points) ? "bg-green-50 text-success" : "bg-red-50 text-danger",
                    )}
                  >
                    {Number(q.awarded) >= Number(q.points) ? <CheckCircle2 className="size-3" aria-hidden /> : <XCircle className="size-3" aria-hidden />}
                    {formatScore(q.awarded)}/{formatScore(q.points)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-plum-soft">{TYPE_LABEL[q.type]}</p>
              <Answer q={q} revealed={r.revealed} />
              {r.revealed && q.explanation && (
                <p className="mt-3 rounded-2xl bg-mauve p-3 text-sm">
                  <b>Giải thích: </b>
                  {q.explanation}
                </p>
              )}
              {r.revealed && q.grader_comment && (
                <p className="mt-2 rounded-2xl bg-cream p-3 text-sm">
                  <b>Nhận xét của giáo viên: </b>
                  {q.grader_comment}
                </p>
              )}
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Answer({ q, revealed }: { q: RQ; revealed: boolean }) {
  if (q.type === "single" || q.type === "multiple" || q.type === "true_false") {
    return (
      <ul className="mt-3 flex flex-col gap-1">
        {q.options.map((o) => (
          <li
            key={o.id}
            className={cn(
              "rounded-xl border-2 px-3 py-2 text-sm",
              revealed && o.is_correct ? "border-success bg-green-50" : o.chosen ? "border-accent bg-accent/10" : "border-blush/60 bg-white",
            )}
          >
            {o.chosen ? "● " : "○ "}
            {o.text}
            {revealed && o.is_correct && <span className="ml-2 text-xs font-bold text-success">Đáp án đúng</span>}
          </li>
        ))}
      </ul>
    );
  }
  if (q.type === "fill_blank") {
    const text = typeof q.your_answer?.text === "string" ? q.your_answer.text : "";
    return (
      <div className="mt-3 text-sm">
        <p>
          <b>Bạn trả lời: </b>
          {text || <i>(để trống)</i>}
        </p>
        {revealed && q.accepted && q.accepted.length > 0 && (
          <p className="mt-1 text-success">
            <b>Đáp án chấp nhận: </b>
            {q.accepted.join(" · ")}
          </p>
        )}
      </div>
    );
  }
  if (q.type === "essay") {
    const text = typeof q.your_answer?.text === "string" ? q.your_answer.text : "";
    return (
      <div className="mt-3 text-sm">
        <p className="whitespace-pre-wrap rounded-2xl bg-cream p-3">{text || <i>(để trống)</i>}</p>
        {!q.graded && <p className="mt-1 text-xs font-bold text-warning">Đang chờ giáo viên chấm.</p>}
      </div>
    );
  }
  const pairs = (q.your_answer?.pairs ?? {}) as Record<string, string>;
  const rightText = new Map(q.rights.map((x) => [x.id, x.text]));
  return (
    <ul className="mt-3 flex flex-col gap-1 text-sm">
      {q.lefts.map((l) => {
        const chosen = pairs[l.id];
        const correct = rightText.get(l.id);
        const ok = chosen === l.id;
        return (
          <li key={l.id} className="rounded-xl border-2 border-blush/60 bg-white px-3 py-2">
            {l.text} → {chosen ? rightText.get(chosen) : <i>(chưa ghép)</i>}
            {revealed && (ok ? <span className="ml-2 text-xs font-bold text-success">Đúng</span> : <span className="ml-2 text-xs font-bold text-danger">Đúng là: {correct}</span>)}
          </li>
        );
      })}
    </ul>
  );
}
