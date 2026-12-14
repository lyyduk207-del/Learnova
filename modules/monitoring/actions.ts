"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

/** Đánh dấu đã xử lý / mở lại một lỗi. RLS chỉ cho admin trở lên cập nhật. */
export async function setErrorResolvedAction(formData: FormData) {
  await requireUser("admin");
  const id = z.coerce.number().int().positive().safeParse(formData.get("id"));
  const resolved = formData.get("resolved") === "true";
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.from("error_logs").update({ resolved_at: resolved ? new Date().toISOString() : null }).eq("id", id.data);
  revalidatePath("/admin/errors");
}

/** Xóa toàn bộ lỗi đã đánh dấu xử lý để bảng không đầy (giới hạn 2000 dòng). */
export async function purgeResolvedErrorsAction() {
  await requireUser("admin");
  const supabase = await createClient();
  if (!supabase) return;
  await supabase.from("error_logs").delete().not("resolved_at", "is", null);
  revalidatePath("/admin/errors");
}
