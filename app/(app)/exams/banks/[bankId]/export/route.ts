import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { questionsToCsv, templateCsv, type ExportQuestion } from "@/modules/exams/bulk";

const HEADERS = { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" };

/** Xuất ngân hàng câu hỏi ra CSV (mở được bằng Excel). ?mau=1 trả file mẫu để nhập. */
export async function GET(req: Request, { params }: { params: Promise<{ bankId: string }> }) {
  await requireUser("teacher");
  if (new URL(req.url).searchParams.get("mau")) {
    return new Response(templateCsv(), { headers: { ...HEADERS, "Content-Disposition": 'attachment; filename="mau-nhap-cau-hoi.csv"' } });
  }
  const { bankId } = await params;
  if (!z.string().uuid().safeParse(bankId).success) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  if (!supabase) return new Response("Hệ thống chưa được kết nối.", { status: 503 });
  const { data: bank } = await supabase.from("question_banks").select("id").eq("id", bankId).is("deleted_at", null).maybeSingle();
  if (!bank) return new Response("Not found", { status: 404 });
  const { data } = await supabase
    .from("questions")
    .select("type, content, cognitive_level, difficulty, points, explanation, source, question_options(text, match_text, is_correct, position)")
    .eq("bank_id", bankId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(2000);
  const qs: ExportQuestion[] = (data ?? []).map((q) => ({
    type: q.type, content: q.content, cognitive_level: q.cognitive_level, difficulty: q.difficulty, points: Number(q.points),
    explanation: q.explanation, source: q.source, options: q.question_options ?? [],
  })) as ExportQuestion[];
  return new Response(questionsToCsv(qs), { headers: { ...HEADERS, "Content-Disposition": 'attachment; filename="ngan-hang-cau-hoi.csv"' } });
}
