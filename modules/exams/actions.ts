"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { LEVELS, QUESTION_TYPES, parseOptions, type QuestionType } from "./questions";
import { MAX_IMPORT_BYTES, parseQuestionCsv } from "./bulk";

export type ExamFormState = { error?: string; message?: string } | undefined;
export type CallResult = { ok: true } | { ok: false; error: string };

const NOT_CONNECTED = "Hệ thống chưa được kết nối.";
const uuid = z.string().uuid();

/** Thông báo do chính database của EDUVERSE đặt ra (raise exception) thì hiện nguyên văn; lỗi khác dùng câu chung. */
function friendly(error: { code?: string; message?: string } | null | undefined, fallback: string): string {
  return error?.code === "P0001" && error.message ? error.message : fallback;
}

/* ------------------------------ Ngân hàng câu hỏi ------------------------------ */

export async function createBankAction(_: ExamFormState, formData: FormData): Promise<ExamFormState> {
  const user = await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({ title: z.string().trim().min(1, "Vui lòng nhập tên ngân hàng.").max(160), description: z.string().trim().max(2000) })
    .safeParse({ title: formData.get("title"), description: formData.get("description") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data, error } = await supabase
    .from("question_banks")
    .insert({ owner_id: user.id, title: parsed.data.title, description: parsed.data.description || null })
    .select("id")
    .single();
  if (error || !data) return { error: "Không tạo được ngân hàng câu hỏi." };
  redirect(`/exams/banks/${data.id}`);
}

const questionSchema = z.object({
  bankId: uuid,
  type: z.enum(QUESTION_TYPES),
  content: z.string().trim().min(1, "Vui lòng nhập nội dung câu hỏi.").max(5000, "Nội dung tối đa 5000 ký tự."),
  explanation: z.string().trim().max(4000, "Giải thích tối đa 4000 ký tự."),
  level: z.enum(LEVELS),
  difficulty: z.coerce.number().int().min(1).max(5),
  points: z.coerce.number().gt(0, "Điểm phải lớn hơn 0.").max(100, "Điểm tối đa 100."),
  source: z.string().trim().max(300),
});

export async function createQuestionAction(_: ExamFormState, formData: FormData): Promise<ExamFormState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = questionSchema.safeParse({
    bankId: formData.get("bankId"),
    type: formData.get("type"),
    content: formData.get("content"),
    explanation: formData.get("explanation") ?? "",
    level: formData.get("level"),
    difficulty: formData.get("difficulty") ?? 2,
    points: formData.get("points") ?? 1,
    source: formData.get("source") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const q = parsed.data;

  const opts = parseOptions(q.type as QuestionType, String(formData.get("options") ?? ""), String(formData.get("tfCorrect") ?? "true"));
  if (!opts.ok) return { error: opts.error };

  const { error } = await supabase.rpc("create_question", {
    p_bank_id: q.bankId,
    p_type: q.type,
    p_content: q.content,
    p_explanation: q.explanation || null,
    p_level: q.level,
    p_difficulty: q.difficulty,
    p_points: q.points,
    p_source: q.source || null,
    p_options: opts.options,
  });
  if (error) return { error: friendly(error, "Không lưu được câu hỏi (bạn có quyền với ngân hàng này không?).") };
  revalidatePath(`/exams/banks/${q.bankId}`);
  return { message: "Đã thêm câu hỏi." };
}

const editSchema = questionSchema.omit({ bankId: true }).extend({ questionId: uuid, bankId: uuid });

/** Sửa câu hỏi. Loại câu không đổi được; câu đang dùng trong đề đã xuất bản bị database từ chối. */
export async function updateQuestionAction(_: ExamFormState, formData: FormData): Promise<ExamFormState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const type = formData.get("type");
  const parsed = editSchema.safeParse({
    questionId: formData.get("questionId"),
    bankId: formData.get("bankId"),
    type,
    content: formData.get("content"),
    explanation: formData.get("explanation") ?? "",
    level: formData.get("level"),
    difficulty: formData.get("difficulty") ?? 2,
    points: formData.get("points") ?? 1,
    source: formData.get("source") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const q = parsed.data;
  const opts = parseOptions(q.type as QuestionType, String(formData.get("options") ?? ""), String(formData.get("tfCorrect") ?? "true"));
  if (!opts.ok) return { error: opts.error };
  const { error } = await supabase.rpc("update_question", {
    p_question_id: q.questionId,
    p_content: q.content,
    p_explanation: q.explanation || null,
    p_level: q.level,
    p_difficulty: q.difficulty,
    p_points: q.points,
    p_source: q.source || null,
    p_options: opts.options,
  });
  if (error) return { error: friendly(error, "Không lưu được thay đổi.") };
  revalidatePath(`/exams/banks/${q.bankId}`);
  redirect(`/exams/banks/${q.bankId}`);
}

/** Nhập câu hỏi từ file CSV. Kiểm tra toàn bộ file trước, rồi lưu trong một giao dịch (tất cả hoặc không câu nào). */
export async function importQuestionsAction(_: ExamFormState, formData: FormData): Promise<ExamFormState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const bankId = uuid.safeParse(formData.get("bankId"));
  const file = formData.get("file");
  if (!bankId.success) return { error: "Thiếu ngân hàng câu hỏi." };
  if (!(file instanceof File) || file.size === 0) return { error: "Hãy chọn file CSV." };
  if (file.size > MAX_IMPORT_BYTES) return { error: "File quá lớn (tối đa 1 MB)." };
  const result = parseQuestionCsv(await file.text());
  if (result.errors.length) return { error: result.errors.join("  •  ") };
  const { data, error } = await supabase.rpc("import_questions", { p_bank_id: bankId.data, p_rows: result.rows });
  if (error) return { error: friendly(error, "Không nhập được file (bạn có quyền với ngân hàng này không?).") };
  revalidatePath(`/exams/banks/${bankId.data}`);
  return { message: `Đã nhập ${data ?? result.rows.length} câu hỏi.` };
}

export async function deleteQuestionAction(formData: FormData) {
  await requireUser("teacher");
  const id = uuid.safeParse(formData.get("questionId"));
  const bank = uuid.safeParse(formData.get("bankId"));
  const supabase = await createClient();
  if (!id.success || !bank.success || !supabase) return;
  // Xóa mềm; RLS chỉ cho chủ câu hỏi hoặc quản trị viên. Câu đã nằm trong đề vẫn giữ nguyên trong đề đó.
  await supabase.from("questions").update({ deleted_at: new Date().toISOString() }).eq("id", id.data);
  revalidatePath(`/exams/banks/${bank.data}`);
}

/* ---------------------------------- Đề thi ---------------------------------- */

const examSchema = z.object({
  title: z.string().trim().min(1, "Vui lòng nhập tên đề thi.").max(160),
  description: z.string().trim().max(4000),
  duration: z.coerce.number().int().min(1, "Thời gian tối thiểu 1 phút.").max(600, "Thời gian tối đa 600 phút."),
  maxAttempts: z.coerce.number().int().min(1).max(20),
  reveal: z.enum(["after_submit", "after_close", "never"]),
});

export async function createExamAction(_: ExamFormState, formData: FormData): Promise<ExamFormState> {
  const user = await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = examSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    duration: formData.get("duration"),
    maxAttempts: formData.get("maxAttempts"),
    reveal: formData.get("reveal"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const e = parsed.data;
  const { data, error } = await supabase
    .from("exams")
    .insert({
      owner_id: user.id,
      title: e.title,
      description: e.description || null,
      duration_minutes: e.duration,
      max_attempts: e.maxAttempts,
      reveal: e.reveal,
      shuffle_questions: formData.get("shuffleQuestions") === "on",
      shuffle_options: formData.get("shuffleOptions") === "on",
    })
    .select("id")
    .single();
  if (error || !data) return { error: "Không tạo được đề thi." };
  redirect(`/exams/${data.id}`);
}

export async function setExamStatusAction(_: ExamFormState, formData: FormData): Promise<ExamFormState> {
  await requireUser("teacher");
  const id = uuid.safeParse(formData.get("examId"));
  const status = z.enum(["draft", "published", "closed"]).safeParse(formData.get("status"));
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  if (!id.success || !status.success) return { error: "Yêu cầu không hợp lệ." };
  const { error } = await supabase.from("exams").update({ status: status.data }).eq("id", id.data);
  if (error) return { error: friendly(error, "Không đổi được trạng thái đề thi.") };
  revalidatePath("/exams");
  revalidatePath(`/exams/${id.data}`);
  return { message: status.data === "published" ? "Đề thi đã được xuất bản." : status.data === "closed" ? "Đề thi đã đóng." : "Đã chuyển về bản nháp." };
}

export async function addExamQuestionAction(formData: FormData) {
  await requireUser("teacher");
  const examId = uuid.safeParse(formData.get("examId"));
  const questionId = uuid.safeParse(formData.get("questionId"));
  const points = z.coerce.number().gt(0).max(100).safeParse(formData.get("points"));
  const supabase = await createClient();
  if (!examId.success || !questionId.success || !points.success || !supabase) return;
  const { data: last } = await supabase
    .from("exam_questions")
    .select("position")
    .eq("exam_id", examId.data)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  await supabase
    .from("exam_questions")
    .insert({ exam_id: examId.data, question_id: questionId.data, points: points.data, position: (last?.position ?? 0) + 1 });
  revalidatePath(`/exams/${examId.data}`);
}

export async function removeExamQuestionAction(formData: FormData) {
  await requireUser("teacher");
  const examId = uuid.safeParse(formData.get("examId"));
  const questionId = uuid.safeParse(formData.get("questionId"));
  const supabase = await createClient();
  if (!examId.success || !questionId.success || !supabase) return;
  await supabase.from("exam_questions").delete().eq("exam_id", examId.data).eq("question_id", questionId.data);
  revalidatePath(`/exams/${examId.data}`);
}

export async function addRandomQuestionsAction(_: ExamFormState, formData: FormData): Promise<ExamFormState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({
      examId: uuid,
      bankId: uuid,
      level: z.enum(["", ...LEVELS]),
      count: z.coerce.number().int().min(1, "Số câu tối thiểu 1.").max(200, "Số câu tối đa 200."),
    })
    .safeParse({ examId: formData.get("examId"), bankId: formData.get("bankId"), level: formData.get("level") ?? "", count: formData.get("count") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data, error } = await supabase.rpc("add_random_questions", {
    p_exam_id: parsed.data.examId,
    p_bank_id: parsed.data.bankId,
    p_level: parsed.data.level || null,
    p_count: parsed.data.count,
  });
  if (error) return { error: friendly(error, "Không thêm được câu hỏi ngẫu nhiên.") };
  revalidatePath(`/exams/${parsed.data.examId}`);
  const n = Number(data ?? 0);
  return n === 0 ? { error: "Không có câu hỏi phù hợp để thêm (có thể đã thêm hết)." } : { message: `Đã thêm ${n} câu hỏi.` };
}

/* ------------------------------- Làm bài thi ------------------------------- */

export async function startAttemptAction(formData: FormData) {
  await requireUser("student");
  const examId = uuid.safeParse(formData.get("examId"));
  const supabase = await createClient();
  if (!examId.success || !supabase) redirect("/exams");
  const { data, error } = await supabase.rpc("start_attempt", { p_exam_id: examId.data });
  if (error || !data) redirect(`/exams/${examId.data}?error=${encodeURIComponent(friendly(error, "Không bắt đầu được bài thi."))}`);
  redirect(`/exams/${examId.data}/take/${data}`);
}

const answerSchema = z.union([
  z.object({ option: z.string().uuid() }).strict(),
  z.object({ options: z.array(z.string().uuid()).max(50) }).strict(),
  z.object({ text: z.string().max(10000) }).strict(),
  z.object({ pairs: z.record(z.string().uuid(), z.string().uuid()) }).strict(),
]);

/** Gọi từ phòng thi để lưu tự động. Máy chủ tự kiểm tra hạn nộp; trả lỗi nếu đã hết giờ. */
export async function saveAnswerAction(attemptId: string, questionId: string, answer: unknown, flagged: boolean): Promise<CallResult> {
  await requireUser("student");
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: NOT_CONNECTED };
  const a = uuid.safeParse(attemptId);
  const q = uuid.safeParse(questionId);
  const v = answer === null ? { success: true as const, data: null } : answerSchema.safeParse(answer);
  if (!a.success || !q.success || !v.success) return { ok: false, error: "Dữ liệu không hợp lệ." };
  const { error } = await supabase.rpc("save_answer", {
    p_attempt_id: a.data,
    p_question_id: q.data,
    p_answer: v.data,
    p_flag: flagged === true,
  });
  return error ? { ok: false, error: friendly(error, "Không lưu được câu trả lời.") } : { ok: true };
}

export async function submitAttemptAction(attemptId: string): Promise<CallResult> {
  await requireUser("student");
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: NOT_CONNECTED };
  const a = uuid.safeParse(attemptId);
  if (!a.success) return { ok: false, error: "Dữ liệu không hợp lệ." };
  const { error } = await supabase.rpc("submit_attempt", { p_attempt_id: a.data });
  return error ? { ok: false, error: friendly(error, "Không nộp được bài.") } : { ok: true };
}

/** Ghi nhận học viên rời tab / thoát toàn màn hình. Chỉ là dấu vết để giáo viên tham khảo, không phải bằng chứng gian lận. */
export async function logAttemptEventAction(attemptId: string, type: string): Promise<void> {
  await requireUser("student");
  const supabase = await createClient();
  const a = uuid.safeParse(attemptId);
  const t = z.enum(["blur", "hidden", "fullscreen_exit"]).safeParse(type);
  if (!supabase || !a.success || !t.success) return;
  await supabase.rpc("log_attempt_event", { p_attempt_id: a.data, p_type: t.data });
}

/* --------------------------------- Chấm bài --------------------------------- */

export async function gradeEssayAction(_: ExamFormState, formData: FormData): Promise<ExamFormState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({
      examId: uuid,
      attemptId: uuid,
      questionId: uuid,
      points: z.coerce.number().min(0, "Điểm không được âm."),
      comment: z.string().trim().max(2000, "Nhận xét tối đa 2000 ký tự."),
    })
    .safeParse({
      examId: formData.get("examId"),
      attemptId: formData.get("attemptId"),
      questionId: formData.get("questionId"),
      points: formData.get("points"),
      comment: formData.get("comment") ?? "",
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.rpc("grade_essay", {
    p_attempt_id: parsed.data.attemptId,
    p_question_id: parsed.data.questionId,
    p_points: parsed.data.points,
    p_comment: parsed.data.comment,
  });
  if (error) return { error: friendly(error, "Không lưu được điểm.") };
  revalidatePath(`/exams/${parsed.data.examId}/grade`);
  return { message: "Đã lưu điểm." };
}
