"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { MAX_SUBMISSION_FILES, checkAttachments } from "@/modules/attachments/validation";
import { pickFiles, uploadAttachments } from "@/modules/attachments/upload";

export type ClassState = { error?: string; message?: string } | undefined;
const NOT_CONNECTED = "Hệ thống chưa được kết nối.";
const uuid = z.string().uuid();

function friendly(error: { code?: string; message?: string } | null | undefined, fallback: string) {
  return error?.code === "P0001" && error.message ? error.message : fallback;
}

export async function createClassAction(_: ClassState, formData: FormData): Promise<ClassState> {
  const user = await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({ name: z.string().trim().min(1, "Vui lòng nhập tên lớp.").max(160), description: z.string().trim().max(2000) })
    .safeParse({ name: formData.get("name"), description: formData.get("description") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data, error } = await supabase
    .from("classes")
    .insert({ owner_id: user.id, name: parsed.data.name, description: parsed.data.description || null })
    .select("id")
    .single();
  if (error || !data) return { error: "Không tạo được lớp." };
  redirect(`/community/${data.id}`);
}

export async function joinClassAction(_: ClassState, formData: FormData): Promise<ClassState> {
  await requireUser("student");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const code = z.string().trim().min(4, "Vui lòng nhập mã lớp.").max(40).safeParse(formData.get("code"));
  if (!code.success) return { error: code.error.issues[0].message };
  const { data, error } = await supabase.rpc("join_class", { p_code: code.data });
  if (error) return { error: friendly(error, "Không tham gia được lớp.") };
  // Mã sai trả về null (migration 0012 ghi nhận lần sai để giới hạn dò mã).
  if (!data) return { error: "Mã lớp không đúng hoặc lớp đã đóng." };
  redirect(`/community/${data}`);
}

export async function leaveClassAction(formData: FormData) {
  const user = await requireUser("student");
  const id = uuid.safeParse(formData.get("classId"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.from("class_members").delete().eq("class_id", id.data).eq("user_id", user.id);
  redirect("/community");
}

export async function regenerateCodeAction(formData: FormData) {
  await requireUser("teacher");
  const id = uuid.safeParse(formData.get("classId"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.rpc("regenerate_join_code", { cid: id.data });
  revalidatePath(`/community/${id.data}`);
}

export async function setClassStatusAction(formData: FormData) {
  await requireUser("teacher");
  const id = uuid.safeParse(formData.get("classId"));
  const status = z.enum(["active", "archived"]).safeParse(formData.get("status"));
  const supabase = await createClient();
  if (!id.success || !status.success || !supabase) return;
  await supabase.from("classes").update({ status: status.data }).eq("id", id.data);
  revalidatePath(`/community/${id.data}`);
  revalidatePath("/community");
}

export async function removeMemberAction(formData: FormData) {
  await requireUser("teacher");
  const cid = uuid.safeParse(formData.get("classId"));
  const uid = uuid.safeParse(formData.get("userId"));
  const supabase = await createClient();
  if (!cid.success || !uid.success || !supabase) return;
  await supabase.from("class_members").delete().eq("class_id", cid.data).eq("user_id", uid.data);
  revalidatePath(`/community/${cid.data}`);
}

export async function createPostAction(_: ClassState, formData: FormData): Promise<ClassState> {
  const user = await requireUser("student");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({ classId: uuid, body: z.string().trim().min(1, "Hãy nhập nội dung.").max(5000, "Tối đa 5000 ký tự.") })
    .safeParse({ classId: formData.get("classId"), body: formData.get("body") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.from("class_posts").insert({ class_id: parsed.data.classId, author_id: user.id, body: parsed.data.body });
  if (error) return { error: "Không đăng được bài (bạn có thuộc lớp này không?)." };
  revalidatePath(`/community/${parsed.data.classId}`);
  return { message: "Đã đăng." };
}

export async function deletePostAction(formData: FormData) {
  await requireUser("student");
  const id = uuid.safeParse(formData.get("postId"));
  const cid = uuid.safeParse(formData.get("classId"));
  const supabase = await createClient();
  if (!id.success || !cid.success || !supabase) return;
  await supabase.from("class_posts").update({ deleted_at: new Date().toISOString() }).eq("id", id.data);
  revalidatePath(`/community/${cid.data}`);
}

export async function createAssignmentAction(_: ClassState, formData: FormData): Promise<ClassState> {
  const user = await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({
      classId: uuid,
      title: z.string().trim().min(1, "Vui lòng nhập tên bài tập.").max(160),
      instructions: z.string().trim().max(10000),
      maxPoints: z.coerce.number().gt(0, "Điểm tối đa phải lớn hơn 0.").max(1000),
      dueAt: z.string().trim(),
    })
    .safeParse({
      classId: formData.get("classId"),
      title: formData.get("title"),
      instructions: formData.get("instructions") ?? "",
      maxPoints: formData.get("maxPoints") ?? 10,
      dueAt: formData.get("dueAt") ?? "",
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  let due: string | null = null;
  if (parsed.data.dueAt) {
    // Ô nhập là giờ Việt Nam (UTC+7).
    const d = new Date(`${parsed.data.dueAt}:00+07:00`);
    if (Number.isNaN(d.getTime())) return { error: "Hạn nộp không hợp lệ." };
    due = d.toISOString();
  }
  const { error } = await supabase.from("assignments").insert({
    class_id: parsed.data.classId,
    created_by: user.id,
    title: parsed.data.title,
    instructions: parsed.data.instructions || null,
    max_points: parsed.data.maxPoints,
    due_at: due,
  });
  if (error) return { error: "Không tạo được bài tập (bạn có phải giáo viên của lớp này không?)." };
  revalidatePath(`/community/${parsed.data.classId}`);
  return { message: "Đã giao bài tập." };
}

export async function submitAssignmentAction(_: ClassState, formData: FormData): Promise<ClassState> {
  const user = await requireUser("student");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({ assignmentId: uuid, classId: uuid, content: z.string().trim().max(20000, "Tối đa 20.000 ký tự.") })
    .safeParse({ assignmentId: formData.get("assignmentId"), classId: formData.get("classId"), content: formData.get("content") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // Kiểm tra tệp TRƯỚC khi lưu bài để không lưu dở dang.
  const files = pickFiles(formData);
  const check = checkAttachments(files, MAX_SUBMISSION_FILES);
  if (!check.ok) return { error: check.error };
  // Cho phép nộp chỉ bằng tệp: RPC yêu cầu nội dung không rỗng nên dùng dòng chú thích.
  const content = parsed.data.content || (files.length > 0 ? "(Bài nộp là tệp đính kèm.)" : "");
  if (!content) return { error: "Hãy nhập bài làm hoặc đính kèm ít nhất một tệp." };

  const { data: submissionId, error } = await supabase.rpc("submit_assignment", { p_assignment_id: parsed.data.assignmentId, p_content: content });
  if (error || !submissionId) return { error: friendly(error, "Không nộp được bài.") };

  let uploadNote = "";
  if (files.length > 0) {
    const r = await uploadAttachments(supabase, { userId: user.id, kind: "submission", refId: String(submissionId), files });
    if (r.errors.length > 0) uploadNote = ` Một số tệp chưa được đính kèm: ${r.errors.join(" ")}`;
  }
  revalidatePath(`/community/${parsed.data.classId}/assignments/${parsed.data.assignmentId}`);
  if (uploadNote) return { error: `Đã lưu bài làm.${uploadNote}` };
  return { message: "Đã nộp bài. Bạn có thể nộp lại cho đến khi giáo viên chấm." };
}

export async function gradeSubmissionAction(_: ClassState, formData: FormData): Promise<ClassState> {
  await requireUser("teacher");
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const parsed = z
    .object({
      submissionId: uuid,
      classId: uuid,
      assignmentId: uuid,
      score: z.coerce.number().min(0, "Điểm không được âm."),
      feedback: z.string().trim().max(2000, "Nhận xét tối đa 2000 ký tự."),
    })
    .safeParse({
      submissionId: formData.get("submissionId"),
      classId: formData.get("classId"),
      assignmentId: formData.get("assignmentId"),
      score: formData.get("score"),
      feedback: formData.get("feedback") ?? "",
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.rpc("grade_submission", {
    p_submission_id: parsed.data.submissionId,
    p_score: parsed.data.score,
    p_feedback: parsed.data.feedback,
  });
  if (error) return { error: friendly(error, "Không lưu được điểm.") };
  revalidatePath(`/community/${parsed.data.classId}/assignments/${parsed.data.assignmentId}`);
  return { message: "Đã lưu điểm và gửi thông báo cho học viên." };
}
