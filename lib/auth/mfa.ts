import type { createClient } from "@/lib/supabase/server";

type Supa = NonNullable<Awaited<ReturnType<typeof createClient>>>;

/**
 * Phiên đã đạt mức xác thực cần thiết chưa? Người dùng chưa bật 2FA luôn đạt (nextLevel = aal1).
 * Người đã bật 2FA mà phiên mới ở aal1 (mới nhập mật khẩu) thì chưa đạt và phải nhập mã TOTP.
 * LƯU Ý: đây là kiểm tra ở tầng ứng dụng (trang, route handler). Nó không thay thế chính sách RLS ở database.
 */
export async function mfaSatisfied(supabase: Supa): Promise<boolean> {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!data) return true; // không đọc được mức xác thực: không tự khóa người dùng; RLS vẫn bảo vệ dữ liệu
  return !(data.nextLevel === "aal2" && data.currentLevel !== "aal2");
}
