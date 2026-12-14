"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

/** Xác thực hai lớp bằng ứng dụng TOTP (Google Authenticator, Authy, 1Password…) qua Supabase Auth MFA. EDUVERSE không tự lưu bí mật TOTP. */
export type MfaState = { error?: string; message?: string; enroll?: { factorId: string; qr: string; secret: string } } | undefined;

const code = z.string().trim().regex(/^\d{6}$/, "Mã gồm đúng 6 chữ số.");
const NOT_CONNECTED = "Hệ thống xác thực chưa được kết nối.";

/** Bắt đầu bật 2FA: tạo yếu tố TOTP chưa xác minh và trả mã QR + khóa nhập tay. Bật xong khi xác nhận mã đầu tiên. */
export async function startTotpEnrollAction(): Promise<MfaState> {
  await requireUser();
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  // Dọn các yếu tố bỏ dở (chưa xác minh) để không tích tụ và không trùng tên.
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `EDUVERSE ${new Date().toISOString()}` });
  if (error || !data) return { error: "Không bắt đầu được việc bật 2FA. Hãy thử lại." };
  return { enroll: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
}

/** Xác nhận mã đầu tiên để kích hoạt yếu tố TOTP. */
export async function confirmTotpAction(_: MfaState, formData: FormData): Promise<MfaState> {
  await requireUser();
  const factorId = z.string().uuid().safeParse(formData.get("factorId"));
  const c = code.safeParse(formData.get("code"));
  if (!factorId.success) return { error: "Yêu cầu không hợp lệ. Hãy bắt đầu lại." };
  if (!c.success) return { error: c.error.issues[0].message };
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factorId.data, code: c.data });
  if (error) return { error: "Mã không đúng hoặc đã hết hạn. Hãy nhập mã mới nhất trong ứng dụng." };
  revalidatePath("/settings");
  return { message: "Đã bật xác thực hai lớp. Từ lần đăng nhập sau bạn sẽ cần mã trong ứng dụng." };
}

/** Tắt 2FA. Phải nhập mã hiện tại để chứng minh vẫn giữ thiết bị. */
export async function disableTotpAction(_: MfaState, formData: FormData): Promise<MfaState> {
  await requireUser();
  const factorId = z.string().uuid().safeParse(formData.get("factorId"));
  const c = code.safeParse(formData.get("code"));
  if (!factorId.success) return { error: "Yêu cầu không hợp lệ." };
  if (!c.success) return { error: c.error.issues[0].message };
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const verify = await supabase.auth.mfa.challengeAndVerify({ factorId: factorId.data, code: c.data });
  if (verify.error) return { error: "Mã không đúng hoặc đã hết hạn." };
  const { error } = await supabase.auth.mfa.unenroll({ factorId: factorId.data });
  if (error) return { error: "Không tắt được 2FA. Hãy thử lại." };
  revalidatePath("/settings");
  return { message: "Đã tắt xác thực hai lớp." };
}

/** Bước 2 khi đăng nhập: nhập mã TOTP để nâng phiên lên aal2. */
export async function mfaLoginAction(_: MfaState, formData: FormData): Promise<MfaState> {
  const c = code.safeParse(formData.get("code"));
  if (!c.success) return { error: c.error.issues[0].message };
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: list } = await supabase.auth.mfa.listFactors();
  const factor = list?.totp?.[0];
  if (!factor) redirect("/dashboard"); // không còn yếu tố đã xác minh → không cần bước này
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: c.data });
  if (error) return { error: "Mã không đúng hoặc đã hết hạn. Hãy nhập mã mới nhất." };
  redirect("/dashboard");
}
