import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Download, Pencil, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/Card";
import { CreateQuestionForm, ImportQuestionsForm } from "@/components/exams/ExamForms";
import { deleteQuestionAction } from "@/modules/exams/actions";
import { LEVEL_LABEL, TYPE_LABEL, type Level, type QuestionType } from "@/modules/exams/questions";

export const metadata: Metadata = { title: "Ngân hàng câu hỏi" };

export default async function BankPage({ params }: { params: Promise<{ bankId: string }> }) {
  await requireUser("teacher");
  const { bankId } = await params;
  if (!z.string().uuid().safeParse(bankId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();

  const { data: bank } = await supabase
    .from("question_banks")
    .select("id, title, description")
    .eq("id", bankId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!bank) notFound();

  const { data: questions } = await supabase
    .from("questions")
    .select("id, type, content, cognitive_level, points, difficulty")
    .eq("bank_id", bankId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(500);

  return (
    <div className="flex flex-col gap-5">
      <header>
        <Link href="/exams" className="text-sm font-bold text-accent-dark underline">
          ← Trung tâm khảo thí
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">{bank.title}</h1>
        {bank.description && <p className="mt-1 text-sm text-plum-soft">{bank.description}</p>}
        <p className="mt-1 text-xs text-plum-soft">{questions?.length ?? 0} câu hỏi</p>
      </header>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="flex flex-col gap-3 lg:col-span-3">
          {(questions ?? []).length === 0 ? (
            <Card tone="pink">
              <p className="text-sm">Ngân hàng này chưa có câu hỏi. Hãy thêm câu đầu tiên ở khung bên cạnh.</p>
            </Card>
          ) : (
            <ul className="flex flex-col gap-2">
              {(questions ?? []).map((q) => (
                <li key={q.id}>
                  <Card className="!p-4">
                    <div className="flex items-start justify-between gap-1">
                      <div className="min-w-0">
                        <p className="line-clamp-3 whitespace-pre-wrap text-sm font-semibold">{q.content}</p>
                        <p className="mt-1 text-xs text-plum-soft">
                          {TYPE_LABEL[q.type as QuestionType]} · {LEVEL_LABEL[q.cognitive_level as Level]} · {q.points} điểm · độ khó {q.difficulty}/5
                        </p>
                      </div>
                      <Link
                        href={`/exams/banks/${bankId}/questions/${q.id}/edit`}
                        aria-label="Sửa câu hỏi"
                        className="grid size-11 shrink-0 place-items-center rounded-xl text-accent-dark hover:bg-pink"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Link>
                      <form action={deleteQuestionAction}>
                        <input type="hidden" name="questionId" value={q.id} />
                        <input type="hidden" name="bankId" value={bankId} />
                        <button
                          type="submit"
                          aria-label="Xóa câu hỏi"
                          className="grid size-11 shrink-0 place-items-center rounded-xl text-danger hover:bg-red-50"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </form>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-plum-soft">
            Xóa một câu khỏi ngân hàng không làm mất câu đó trong các đề thi đã dùng nó.
          </p>
        </div>
        <Card className="lg:col-span-2 lg:self-start">
          <CardTitle>Thêm câu hỏi</CardTitle>
          <div className="mt-3">
            <CreateQuestionForm bankId={bankId} />
          </div>
        </Card>
        <Card className="lg:col-span-2 lg:self-start">
          <CardTitle>Nhập / xuất bằng Excel</CardTitle>
          <p className="mt-2 text-xs text-plum-soft">
            Tải file mẫu, điền câu hỏi trong Excel, lưu dạng CSV rồi nhập vào đây. Nếu có một dòng lỗi, sẽ không câu nào được lưu.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm font-bold">
            <a href={`/exams/banks/${bankId}/export?mau=1`} className="inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-blush px-3 hover:bg-pink">
              <Download className="size-4" aria-hidden /> File mẫu
            </a>
            <a href={`/exams/banks/${bankId}/export`} className="inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-blush px-3 hover:bg-pink">
              <Download className="size-4" aria-hidden /> Xuất ngân hàng này
            </a>
          </div>
          <div className="mt-3">
            <ImportQuestionsForm bankId={bankId} />
          </div>
        </Card>
      </div>
    </div>
  );
}
