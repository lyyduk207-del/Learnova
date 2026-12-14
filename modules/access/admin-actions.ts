"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { ROLES } from "./roles";
import type { AuthFormState } from "./actions";

const schema = z.object({
  userId: z.string().uuid(),
  role: z.enum(ROLES),
  status: z.enum(["active", "locked"]),
});

/**
 * Đổi vai trò/trạng thái. Kiểm tra quyền ở 3 lớp: requireUser (admin trở lên),
 * RLS (chỉ admin được update profiles của người khác) và trigger database
 * (chặn tự đổi quyền chính mình; chỉ Super Admin được đổi vai trò admin trở lên).
 */
export async function updateUserAccessAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  await requireUser("admin");
  const parsed = schema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
    status: formData.get("status"),
  });
  if (!parsed.success) return { error: "Dữ liệu không hợp lệ." };

  const supabase = await createClient();
  if (!supabase) return { error: "Hệ thống chưa được kết nối." };

  const { error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role, status: parsed.data.status })
    .eq("id", parsed.data.userId);

  if (error) return { error: error.message.includes("quyền") || error.message.includes("Chỉ") || error.message.includes("tự") ? error.message : "Không thể cập nhật người dùng." };
  revalidatePath("/admin/users");
  return { message: "Đã cập nhật." };
}
