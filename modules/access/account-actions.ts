"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { AuthFormState } from "./actions";

export async function updateProfileAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({ fullName: z.string().trim().min(2, "Họ tên cần ít nhất 2 ký tự.").max(80) })
    .safeParse({ fullName: formData.get("fullName") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: "Hệ thống chưa được kết nối." };
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Phiên đăng nhập đã hết hạn." };

  // Chỉ cập nhật full_name. role/status không bao giờ nhận từ form; RLS + trigger cũng chặn.
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.fullName }).eq("id", auth.user.id);
  if (error) return { error: "Không thể lưu hồ sơ. Vui lòng thử lại." };

  revalidatePath("/", "layout");
  return { message: "Đã lưu hồ sơ." };
}

export async function changePasswordAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({
      password: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(72),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, { message: "Mật khẩu nhập lại không khớp.", path: ["confirm"] })
    .safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: "Hệ thống chưa được kết nối." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "Không thể đổi mật khẩu. Hãy đăng nhập lại và thử lần nữa." };
  return { message: "Đã đổi mật khẩu." };
}

export async function markNotificationReadAction(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  if (!supabase) return;
  // RLS giới hạn ở thông báo của chính người dùng.
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id.data);
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
}
