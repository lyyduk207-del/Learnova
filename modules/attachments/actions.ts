"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

/** Xóa tệp đính kèm của chính mình (bài nộp chưa chấm, hoặc báo cáo góp ý). Quyền do hàm SQL remove_*_file quyết định. */
export async function removeAttachmentAction(formData: FormData) {
  await requireUser();
  const kind = z.enum(["submission", "feedback"]).safeParse(formData.get("kind"));
  const id = z.string().uuid().safeParse(formData.get("id"));
  const back = String(formData.get("back") ?? "");
  const supabase = await createClient();
  if (!kind.success || !id.success || !supabase) return;

  const { data: path, error } = await supabase.rpc(kind.data === "submission" ? "remove_submission_file" : "remove_feedback_file", { p_file_id: id.data });
  if (!error && typeof path === "string" && path) await supabase.storage.from("attachments").remove([path]);
  // Chỉ revalidate đường dẫn nội bộ.
  if (back.startsWith("/") && !back.startsWith("//")) revalidatePath(back);
}
