"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { reorder } from "./progress";

export type LearningFormState = { error?: string; message?: string } | undefined;

const NOT_CONNECTED = "Hệ thống chưa được kết nối.";
const uuid = z.string().uuid();

const courseSchema = z.object({
  title: z.string().trim().min(1, "Vui lòng nhập tên khóa học.").max(160),
  description: z.string().trim().max(4000),
});

/** Tạo khóa học (giáo viên trở lên). Luôn bắt đầu ở trạng thái nháp, không tự xuất bản. */
export async function createCourseAction(_: LearningFormState, formData: FormData): Promise<LearningFormState> {
  const user = await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };

  const parsed = courseSchema.safeParse({ title: formData.get("title"), description: formData.get("description") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { data, error } = await supabase
    .from("courses")
    .insert({ owner_id: user.id, title: parsed.data.title, description: parsed.data.description || null })
    .select("id")
    .single();
  if (error || !data) return { error: "Không tạo được khóa học." };
  redirect(`/learning/${data.id}`);
}

export async function setCourseStatusAction(formData: FormData) {
  await requireUser("teacher");
  const id = uuid.safeParse(formData.get("courseId"));
  const status = z.enum(["draft", "published", "archived"]).safeParse(formData.get("status"));
  const supabase = await createClient();
  if (!id.success || !status.success || !supabase) return;
  // RLS (can_manage_course) quyết định ai được đổi.
  await supabase.from("courses").update({ status: status.data }).eq("id", id.data);
  revalidatePath("/learning");
  revalidatePath(`/learning/${id.data}`);
}

export async function addChapterAction(_: LearningFormState, formData: FormData): Promise<LearningFormState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const courseId = uuid.safeParse(formData.get("courseId"));
  const title = z.string().trim().min(1, "Vui lòng nhập tên chương.").max(160).safeParse(formData.get("title"));
  if (!courseId.success) return { error: "Khóa học không hợp lệ." };
  if (!title.success) return { error: title.error.issues[0].message };

  const { count } = await supabase.from("chapters").select("id", { count: "exact", head: true }).eq("course_id", courseId.data);
  const { error } = await supabase
    .from("chapters")
    .insert({ course_id: courseId.data, title: title.data, position: (count ?? 0) + 1 });
  if (error) return { error: "Không thêm được chương (bạn có quyền quản lý khóa học này không?)." };
  revalidatePath(`/learning/${courseId.data}`);
  return { message: "Đã thêm chương." };
}

const lessonSchema = z.object({
  courseId: uuid,
  chapterId: uuid,
  title: z.string().trim().min(1, "Vui lòng nhập tên bài học.").max(160),
  body: z.string().max(50000, "Nội dung quá dài (tối đa 50.000 ký tự)."),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((u) => u === "" || (/^https?:\/\//i.test(u) && URL.canParse(u)), "Liên kết phải bắt đầu bằng http hoặc https."),
});

export async function addLessonAction(_: LearningFormState, formData: FormData): Promise<LearningFormState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };

  const parsed = lessonSchema.safeParse({
    courseId: formData.get("courseId"),
    chapterId: formData.get("chapterId"),
    title: formData.get("title"),
    body: String(formData.get("body") ?? ""),
    url: String(formData.get("url") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  // Chương phải thuộc đúng khóa học này (tránh gắn bài học chéo khóa học).
  const { data: chapter } = await supabase
    .from("chapters")
    .select("id")
    .eq("id", d.chapterId)
    .eq("course_id", d.courseId)
    .maybeSingle();
  if (!chapter) return { error: "Chương không thuộc khóa học này." };

  const { count } = await supabase.from("lessons").select("id", { count: "exact", head: true }).eq("chapter_id", d.chapterId);
  const { data: lesson, error } = await supabase
    .from("lessons")
    .insert({ chapter_id: d.chapterId, course_id: d.courseId, title: d.title, position: (count ?? 0) + 1 })
    .select("id")
    .single();
  if (error || !lesson) return { error: "Không thêm được bài học." };

  const { error: contentErr } = await supabase
    .from("lesson_contents")
    .insert({ lesson_id: lesson.id, body: d.body, external_url: d.url || null });
  if (contentErr) {
    await supabase.from("lessons").delete().eq("id", lesson.id); // không để bài học rỗng nửa vời
    return { error: "Không lưu được nội dung bài học." };
  }
  revalidatePath(`/learning/${d.courseId}`);
  return { message: "Đã thêm bài học." };
}

export async function enrollAction(formData: FormData) {
  const user = await requireUser();
  const id = uuid.safeParse(formData.get("courseId"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.from("enrollments").upsert({ course_id: id.data, user_id: user.id }, { onConflict: "course_id,user_id", ignoreDuplicates: true });
  revalidatePath("/learning");
  revalidatePath(`/learning/${id.data}`);
}

export async function unenrollAction(formData: FormData) {
  const user = await requireUser();
  const id = uuid.safeParse(formData.get("courseId"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.from("enrollments").delete().eq("course_id", id.data).eq("user_id", user.id);
  revalidatePath("/learning");
  revalidatePath(`/learning/${id.data}`);
}

/** Đánh dấu hoàn thành/bỏ đánh dấu. Tiến độ chỉ ghi khi người học tự bấm; RLS yêu cầu đã ghi danh. */
export async function toggleLessonCompleteAction(formData: FormData) {
  const user = await requireUser();
  const courseId = uuid.safeParse(formData.get("courseId"));
  const lessonId = uuid.safeParse(formData.get("lessonId"));
  const done = formData.get("done") === "1";
  const supabase = await createClient();
  if (!courseId.success || !lessonId.success || !supabase) return;

  if (done) {
    await supabase.from("lesson_progress").delete().eq("user_id", user.id).eq("lesson_id", lessonId.data);
  } else {
    await supabase
      .from("lesson_progress")
      .upsert({ user_id: user.id, lesson_id: lessonId.data, course_id: courseId.data }, { onConflict: "user_id,lesson_id", ignoreDuplicates: true });
  }
  revalidatePath(`/learning/${courseId.data}`);
  revalidatePath(`/learning/${courseId.data}/lessons/${lessonId.data}`);
  revalidatePath("/learning");
}

/* ------------------------- Chỉnh sửa, sắp xếp, xóa ------------------------- */
// RLS (can_manage_course) quyết định ai được ghi; các hàm dưới đây chỉ kiểm tra dữ liệu đầu vào.

const titleSchema = z.string().trim().min(1, "Tên không được để trống.").max(160, "Tên tối đa 160 ký tự.");

export async function renameChapterAction(formData: FormData) {
  await requireUser("teacher");
  const courseId = uuid.safeParse(formData.get("courseId"));
  const id = uuid.safeParse(formData.get("chapterId"));
  const title = titleSchema.safeParse(formData.get("title"));
  const supabase = await createClient();
  if (!courseId.success || !id.success || !title.success || !supabase) return;
  await supabase.from("chapters").update({ title: title.data }).eq("id", id.data).eq("course_id", courseId.data);
  revalidatePath(`/learning/${courseId.data}`);
}

export async function deleteChapterAction(formData: FormData) {
  await requireUser("teacher");
  const courseId = uuid.safeParse(formData.get("courseId"));
  const id = uuid.safeParse(formData.get("chapterId"));
  const supabase = await createClient();
  if (!courseId.success || !id.success || !supabase) return;
  if (formData.get("confirm") !== "on") return; // phải tích ô xác nhận
  await supabase.from("chapters").delete().eq("id", id.data).eq("course_id", courseId.data);
  revalidatePath(`/learning/${courseId.data}`);
}

export async function moveChapterAction(formData: FormData) {
  await requireUser("teacher");
  const courseId = uuid.safeParse(formData.get("courseId"));
  const id = uuid.safeParse(formData.get("chapterId"));
  const dir = z.enum(["up", "down"]).safeParse(formData.get("dir"));
  const supabase = await createClient();
  if (!courseId.success || !id.success || !dir.success || !supabase) return;
  const { data } = await supabase.from("chapters").select("id, position").eq("course_id", courseId.data);
  for (const c of reorder(data ?? [], id.data, dir.data)) {
    await supabase.from("chapters").update({ position: c.position }).eq("id", c.id).eq("course_id", courseId.data);
  }
  revalidatePath(`/learning/${courseId.data}`);
}

export async function deleteLessonAction(formData: FormData) {
  await requireUser("teacher");
  const courseId = uuid.safeParse(formData.get("courseId"));
  const id = uuid.safeParse(formData.get("lessonId"));
  const supabase = await createClient();
  if (!courseId.success || !id.success || !supabase) return;
  if (formData.get("confirm") !== "on") return;
  await supabase.from("lessons").delete().eq("id", id.data).eq("course_id", courseId.data);
  revalidatePath(`/learning/${courseId.data}`);
  redirect(`/learning/${courseId.data}`);
}

export async function moveLessonAction(formData: FormData) {
  await requireUser("teacher");
  const courseId = uuid.safeParse(formData.get("courseId"));
  const id = uuid.safeParse(formData.get("lessonId"));
  const dir = z.enum(["up", "down"]).safeParse(formData.get("dir"));
  const supabase = await createClient();
  if (!courseId.success || !id.success || !dir.success || !supabase) return;
  const { data: me } = await supabase.from("lessons").select("chapter_id").eq("id", id.data).eq("course_id", courseId.data).maybeSingle();
  if (!me) return;
  const { data } = await supabase.from("lessons").select("id, position").eq("chapter_id", me.chapter_id);
  for (const l of reorder(data ?? [], id.data, dir.data)) {
    await supabase.from("lessons").update({ position: l.position }).eq("id", l.id).eq("chapter_id", me.chapter_id);
  }
  revalidatePath(`/learning/${courseId.data}`);
}

export async function updateLessonAction(_: LearningFormState, formData: FormData): Promise<LearningFormState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({ courseId: uuid, lessonId: uuid, title: titleSchema, body: lessonSchema.shape.body, url: lessonSchema.shape.url })
    .safeParse({
      courseId: formData.get("courseId"),
      lessonId: formData.get("lessonId"),
      title: formData.get("title"),
      body: String(formData.get("body") ?? ""),
      url: String(formData.get("url") ?? ""),
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const { data: updated, error } = await supabase.from("lessons").update({ title: d.title }).eq("id", d.lessonId).eq("course_id", d.courseId).select("id");
  if (error || !updated || updated.length === 0) return { error: "Không sửa được bài học (bạn có quyền quản lý khóa học này không?)." };
  const { error: cErr } = await supabase.from("lesson_contents").upsert({ lesson_id: d.lessonId, body: d.body, external_url: d.url || null }, { onConflict: "lesson_id" });
  if (cErr) return { error: "Đã đổi tên nhưng không lưu được nội dung bài học." };
  revalidatePath(`/learning/${d.courseId}`);
  revalidatePath(`/learning/${d.courseId}/lessons/${d.lessonId}`);
  return { message: "Đã lưu bài học." };
}

/**
 * Ghi chú và flashcard cá nhân. RLS buộc user_id khớp phiên đăng nhập.
 * Khi lưu thất bại, chuyển về trang kèm mã lỗi để giao diện báo cho người dùng (trước đây thất bại một cách im lặng).
 */
function fail(code: "note" | "card"): never {
  redirect(`/learning?error=${code}`);
}

const noteSchema = z.object({ title: z.string().trim().min(1).max(160), body: z.string().max(12000) });

export async function createStudyNoteAction(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  if (!supabase) fail("note");
  const parsed = noteSchema.safeParse({ title: formData.get("title"), body: formData.get("body") ?? "" });
  if (!parsed.success) fail("note");
  const { error } = await supabase.from("study_notes").insert({ user_id: user.id, ...parsed.data });
  if (error) fail("note");
  revalidatePath("/learning");
}

export async function updateStudyNoteAction(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const id = uuid.safeParse(formData.get("id"));
  if (!supabase || !id.success) fail("note");
  const parsed = noteSchema.safeParse({ title: formData.get("title"), body: formData.get("body") ?? "" });
  if (!parsed.success) fail("note");
  const { data, error } = await supabase.from("study_notes").update(parsed.data).eq("id", id.data).eq("user_id", user.id).select("id");
  if (error || !data || data.length === 0) fail("note");
  revalidatePath("/learning");
}

export async function deleteStudyNoteAction(formData: FormData) {
  const user = await requireUser();
  const id = uuid.safeParse(formData.get("id"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.from("study_notes").delete().eq("id", id.data).eq("user_id", user.id);
  revalidatePath("/learning");
}

const cardSchema = z.object({
  front: z.string().trim().min(1).max(1000),
  back: z.string().trim().min(1).max(3000),
  subject: z.string().trim().min(1).max(80),
});

export async function createFlashcardAction(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  if (!supabase) fail("card");
  const parsed = cardSchema.safeParse({ front: formData.get("front"), back: formData.get("back"), subject: formData.get("subject") || "Chung" });
  if (!parsed.success) fail("card");
  const { error } = await supabase.from("flashcards").insert({ user_id: user.id, ...parsed.data });
  if (error) fail("card");
  revalidatePath("/learning");
}

/** Ghi kết quả một lần ôn (0 Quên, 1 Khó, 2 Nhớ, 3 Dễ). Lịch ôn do hàm SQL review_flashcard tính. */
export async function reviewFlashcardAction(formData: FormData) {
  await requireUser();
  const id = uuid.safeParse(formData.get("id"));
  const grade = z.coerce.number().int().min(0).max(3).safeParse(formData.get("grade"));
  const supabase = await createClient();
  if (!id.success || !grade.success || !supabase) return;
  await supabase.rpc("review_flashcard", { p_id: id.data, p_grade: grade.data });
  revalidatePath("/learning");
}

export async function deleteFlashcardAction(formData: FormData) {
  const user = await requireUser();
  const id = uuid.safeParse(formData.get("id"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.from("flashcards").delete().eq("id", id.data).eq("user_id", user.id);
  revalidatePath("/learning");
}
