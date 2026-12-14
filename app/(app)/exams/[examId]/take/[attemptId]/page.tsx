import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ExamRoom, type PaperQuestion } from "@/components/exams/ExamRoom";

export const metadata: Metadata = { title: "Phòng thi" };

type Paper = {
  attempt: { id: string; exam_id: string; status: string; deadline_at: string; server_now: string };
  exam: { title: string; description?: string | null };
  questions: PaperQuestion[];
};

export default async function TakePage({ params }: { params: Promise<{ examId: string; attemptId: string }> }) {
  await requireUser("student");
  const { examId, attemptId } = await params;
  if (!z.string().uuid().safeParse(examId).success || !z.string().uuid().safeParse(attemptId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();

  // Đề bài đến từ hàm get_attempt_paper: không bao giờ chứa đáp án đúng hay lời giải.
  const { data, error } = await supabase.rpc("get_attempt_paper", { p_attempt_id: attemptId });
  if (error || !data) notFound();
  const paper = data as Paper;
  if (paper.attempt.exam_id !== examId) notFound();

  if (paper.attempt.status !== "in_progress") redirect(`/exams/${examId}/result/${attemptId}`);

  return (
    <ExamRoom
      attemptId={attemptId}
      examId={examId}
      title={paper.exam.title}
      description={paper.exam.description ?? null}
      deadlineAt={paper.attempt.deadline_at}
      serverNow={paper.attempt.server_now}
      questions={paper.questions}
    />
  );
}
