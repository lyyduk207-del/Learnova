import { getSupabaseConfig } from "@/lib/supabase/env";
import { routeOnly, scrubText } from "./scrub";

export type ErrorReport = {
  source: "server" | "client";
  message: unknown;
  stack?: unknown;
  route?: unknown;
  digest?: unknown;
};

/**
 * Ghi một lỗi vào bảng error_logs qua hàm log_error() của database, bằng khóa anon (không cần service role;
 * hàm tự giới hạn tốc độ/số dòng). KHÔNG BAO GIỜ ném lỗi: giám sát lỗi không được làm hỏng chính yêu cầu đang xử lý.
 * Luôn in ra console để xem trong Render Logs kể cả khi database chưa kết nối hoặc chưa chạy migration 0013.
 */
export async function reportError(e: ErrorReport): Promise<void> {
  const payload = {
    p_source: e.source,
    p_message: scrubText(e.message, 500) || "(không có thông điệp)",
    p_stack: scrubText(e.stack, 4000) || null,
    p_route: routeOnly(e.route) || null,
    p_digest: scrubText(e.digest, 100) || null,
  };
  console.error(`[eduverse:${e.source}-error]`, payload.p_route ?? "", payload.p_message, payload.p_digest ?? "");

  try {
    const { url, anonKey, configured } = getSupabaseConfig();
    if (!configured || !url || !anonKey) return;
    await fetch(`${url}/rest/v1/rpc/log_error`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    /* nuốt lỗi có chủ ý */
  }
}
