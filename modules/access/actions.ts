"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { mfaSatisfied } from "@/lib/auth/mfa";

export type AuthFormState = { error?: string; message?: string } | undefined;

const emailSchema = z.string().trim().toLowerCase().email("Email không hợp lệ.").max(254);
const passwordSchema = z
  .string()
  .min(8, "Mật khẩu cần ít nhất 8 ký tự.")
  .max(72, "Mật khẩu tối đa 72 ký tự.");

const NOT_CONFIGURED =
  "Hệ thống xác thực chưa được kết nối. Hãy cấu hình NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY (xem README).";

export async function signInAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({ email: emailSchema, password: z.string().min(1, "Vui lòng nhập mật khẩu.") })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Email hoặc mật khẩu không đúng, hoặc email chưa được xác minh." };
  // Tài khoản đã bật 2FA: chuyển sang bước nhập mã TOTP trước khi vào hệ thống.
  if (!(await mfaSatisfied(supabase))) redirect("/login/mfa");
  redirect("/dashboard");
}

export async function signUpAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({
      fullName: z.string().trim().min(2, "Vui lòng nhập họ tên.").max(80),
      email: emailSchema,
      password: passwordSchema,
    })
    .safeParse({
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      password: formData.get("password"),
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };

  // Báo rõ khi đăng ký đang đóng (migration 0012 cũng chặn ở database). Lỗi/chưa có hàm → coi như đang mở.
  const { data: open } = await supabase.rpc("registration_open");
  if (open === false) return { error: "Đăng ký tài khoản mới đang tạm đóng. Vui lòng liên hệ quản trị viên." };

  const origin = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    // Vai trò KHÔNG được truyền từ client; trigger database luôn gán "student".
    options: { data: { full_name: parsed.data.fullName }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) return { error: "Không thể tạo tài khoản. Email có thể đã được sử dụng." };

  if (data.session) redirect("/dashboard");
  return { message: "Đã gửi email xác minh. Hãy mở email và bấm vào liên kết để kích hoạt tài khoản." };
}

export async function forgotPasswordAction(_: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };

  const origin = (await headers()).get("origin") ?? "";
  await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${origin}/auth/callback?next=/settings` });
  // Luôn trả cùng một thông báo để không lộ email nào đã đăng ký.
  return { message: "Nếu email tồn tại, chúng mình đã gửi liên kết đặt lại mật khẩu." };
}

export async function signOutAction() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/login");
}
