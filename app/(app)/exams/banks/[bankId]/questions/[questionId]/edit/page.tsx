import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/Card";
import { EditQuestionForm } from "@/components/exams/ExamForms";
import { optionsToText } from "@/modules/exams/bulk";
import type { Level, QuestionType } from "@/modules/exams/questions";

export const metadata: Metadata = { title: "Sửa câu hỏi" };

export default async function EditQuestionPage({ params }: { params: Promise<{ bankId: string; questionId: string }> }) {
  await requireUser("teacher");
  const { bankId, questionId } = await params;
  const id = z.string().uuid();
  if (!id.safeParse(bankId).success || !id.safeParse(questionId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();
  const { data: q } = await supabase
    .from("questions")
    .select("id, bank_id, type, content, explanation, cognitive_level, difficulty, points, source, question_options(text, match_text, is_correct, position)")
    .eq("id", questionId)
    .eq("bank_id", bankId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!q) notFound();
  const type = q.type as QuestionType;
  const text = optionsToText(type, q.question_options ?? []);
  return (
    <div className="flex flex-col gap-5">
      <header>
        <Link href={`/exams/banks/${bankId}`} className="text-sm font-bold text-accent-dark underline">
          ← Ngân hàng câu hỏi
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">Sửa câu hỏi</h1>
      </header>
      <Card className="max-w-2xl">
        <CardTitle>Nội dung</CardTitle>
        <div className="mt-3">
          <EditQuestionForm
            bankId={bankId}
            questionId={questionId}
            type={type}
            initial={{
              content: q.content,
              options: text,
              level: q.cognitive_level as Level,
              difficulty: q.difficulty,
              points: Number(q.points),
              source: q.source ?? "",
              explanation: q.explanation ?? "",
            }}
          />
        </div>
      </Card>
    </div>
  );
}
