"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { MAX_FEEDBACK_FILES, checkAttachments } from "@/modules/attachments/validation";
import { pickFiles, uploadAttachments } from "@/modules/attachments/upload";

export type FeedbackState = { error?: string; message?: string } | undefined;

const KINDS = ["bug", "idea", "question", "other"] as const;
const STATUSES = ["new", "triaged", "in_progress", "resolved", "wont_fix"] as const;


export async function submitFeedbackAction(_: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const user = await requireUser();
  const supabase = await createClient();
  if (!supabase) return { error: "Hệ thống chưa được kết nối." };
  const parsed = z
    .object({
      kind: z.enum(KINDS),
      title: z.string().trim().min(3, "Tiêu đề cần ít nhất 3 ký tự.").max(160, "Tiêu đề tối đa 160 ký tự."),
      body: z.string().trim().min(5, "Hãy mô tả chi tiết hơn (ít nhất 5 ký tự).").max(5000, "Nội dung tối đa 5000 ký tự."),
      pageUrl: z.string().trim().max(500),
    })
    .safeParse({ kind: formData.get("kind"), title: formData.get("title"), body: formData.get("body"), pageUrl: formData.get("pageUrl") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // Kiểm tra tệp trước khi tạo báo cáo.
  const files = pickFiles(formData);
  const check = checkAttachments(files, MAX_FEEDBACK_FILES);
  if (!check.ok) return { error: check.error };

  const { data: report, error } = await supabase
    .from("feedback_reports")
    .insert({ user_id: user.id, kind: parsed.data.kind, title: parsed.data.title, body: parsed.data.body, page_url: parsed.data.pageUrl || null })
    .select("id")
    .single();
  if (error || !report) return { error: error?.code === "P0001" ? error.message : "Không gửi được báo cáo." };

  let note = "";
  if (files.length > 0) {
    const r = await uploadAttachments(supabase, { userId: user.id, kind: "feedback", refId: report.id, files });
    if (r.errors.length > 0) note = ` Một số tệp chưa được đính kèm: ${r.errors.join(" ")}`;
  }
  revalidatePath("/feedback");
  if (note) return { error: `Báo cáo đã được gửi.${note}` };
  return { message: "Đã gửi. Cảm ơn bạn! Bạn sẽ nhận thông báo khi báo cáo được cập nhật." };
}

export async function updateFeedbackAction(_: FeedbackState, formData: FormData): Promise<FeedbackState> {
  await requireUser("admin");
  const supabase = await createClient();
  if (!supabase) return { error: "Hệ thống chưa được kết nối." };
  const parsed = z
    .object({ id: z.string().uuid(), status: z.enum(STATUSES), note: z.string().trim().max(2000, "Ghi chú tối đa 2000 ký tự.") })
    .safeParse({ id: formData.get("id"), status: formData.get("status"), note: formData.get("note") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase
    .from("feedback_reports")
    .update({ status: parsed.data.status, admin_note: parsed.data.note || null })
    .eq("id", parsed.data.id);
  if (error) return { error: "Không cập nhật được báo cáo." };
  revalidatePath("/feedback");
  return { message: "Đã cập nhật." };
}
