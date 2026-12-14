import type { createClient } from "@/lib/supabase/server";
import { attachmentPath } from "./validation";

type Supa = NonNullable<Awaited<ReturnType<typeof createClient>>>;
export type AttachmentKind = "submission" | "feedback";

/** Lấy các tệp thật từ biểu mẫu (trình duyệt gửi một File rỗng khi không chọn gì). */
export function pickFiles(formData: FormData): File[] {
  return formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0 && f.name !== "");
}

/**
 * Tải từng tệp lên bucket `attachments` rồi đăng ký trong database qua hàm add_*_file.
 * Nếu đăng ký thất bại (hết hạn mức, bài đã chấm…) thì xóa đối tượng vừa tải để không để lại tệp mồ côi.
 * Không ném lỗi: trả về số tệp lưu được và danh sách lỗi cho từng tệp.
 */
export async function uploadAttachments(
  supabase: Supa,
  opts: { userId: string; kind: AttachmentKind; refId: string; files: File[] },
): Promise<{ saved: number; errors: string[] }> {
  const errors: string[] = [];
  let saved = 0;
  for (const file of opts.files) {
    const path = attachmentPath(opts.userId, opts.kind, opts.refId, file.name, crypto.randomUUID());
    const { error: upErr } = await supabase.storage.from("attachments").upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (upErr) {
      errors.push(`${file.name}: không tải lên được.`);
      continue;
    }
    const rpcName = opts.kind === "submission" ? "add_submission_file" : "add_feedback_file";
    const args =
      opts.kind === "submission"
        ? { p_submission_id: opts.refId, p_path: path, p_name: file.name, p_mime: file.type, p_size: file.size }
        : { p_report_id: opts.refId, p_path: path, p_name: file.name, p_mime: file.type, p_size: file.size };
    const { error } = await supabase.rpc(rpcName, args);
    if (error) {
      await supabase.storage.from("attachments").remove([path]);
      // Thông báo do chính database đặt ra (P0001) thì hiện nguyên văn.
      errors.push(`${file.name}: ${error.code === "P0001" && error.message ? error.message : "không lưu được."}`);
      continue;
    }
    saved++;
  }
  return { saved, errors };
}
