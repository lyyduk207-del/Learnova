import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/env";
import { mfaSatisfied } from "@/lib/auth/mfa";
import { hasRoleAtLeast, isRole, type Role } from "@/modules/access/roles";

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: string;
};

export type SessionResult =
  | { state: "not_configured" }
  | { state: "anonymous" }
  | { state: "mfa_required" }
  | { state: "ok"; user: SessionUser };

/** Đọc phiên + vai trò từ server. Vai trò lấy từ bảng profiles, không tin client. */
export async function getSession(): Promise<SessionResult> {
  // Luôn render theo từng request: không bao giờ để trang riêng tư bị prerender tĩnh
  // (kể cả khi build mà chưa có biến môi trường).
  await connection();
  if (!getSupabaseConfig().configured) return { state: "not_configured" };
  const supabase = await createClient();
  if (!supabase) return { state: "not_configured" };

  const { data } = await supabase.auth.getUser();
  if (!data.user) return { state: "anonymous" };
  // Đã bật 2FA mà phiên mới nhập mật khẩu: phải nhập mã TOTP trước khi vào khu vực riêng tư.
  if (!(await mfaSatisfied(supabase))) return { state: "mfa_required" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, status")
    .eq("id", data.user.id)
    .maybeSingle();

  const role = isRole(profile?.role) ? profile.role : "student";
  return {
    state: "ok",
    user: {
      id: data.user.id,
      email: data.user.email ?? "",
      fullName: profile?.full_name || data.user.email?.split("@")[0] || "Bạn",
      role,
      status: profile?.status ?? "active",
    },
  };
}

/** Yêu cầu đăng nhập; trả về user hoặc chuyển hướng. */
export async function requireUser(minRole: Role = "student"): Promise<SessionUser> {
  const s = await getSession();
  if (s.state === "not_configured") redirect("/login");
  if (s.state === "anonymous") redirect("/login");
  if (s.state === "mfa_required") redirect("/login/mfa");
  if (s.state === "ok") {
    if (s.user.status !== "active") redirect("/login?error=locked");
    if (!hasRoleAtLeast(s.user.role, minRole)) redirect("/dashboard?error=forbidden");
    return s.user;
  }
  redirect("/login");
}
