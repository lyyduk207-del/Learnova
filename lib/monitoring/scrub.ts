/**
 * Làm sạch văn bản lỗi trước khi lưu: lỗi có thể chứa email, token, mật khẩu do người dùng nhập hoặc do thư viện in ra.
 * Đây là lớp giảm thiểu chứ không bảo đảm tuyệt đối; vì vậy nhật ký lỗi chỉ admin đọc được và tự giới hạn độ dài.
 */
export function scrubText(input: unknown, max: number): string {
  let s = typeof input === "string" ? input : input == null ? "" : String(input);
  s = s
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, "[token]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [token]")
    .replace(/\b(password|passwd|pwd|secret|token|api[_-]?key|apikey|authorization|access[_-]?token|refresh[_-]?token|service[_-]?role)(["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&)}\]]+)/gi, "$1$2[ẩn]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]");
  return s.length > max ? s.slice(0, max) : s;
}

/** Chỉ giữ phần đường dẫn của một URL/route (bỏ query, fragment, host) để không lộ mã, token trên URL. */
export function routeOnly(input: unknown, max = 300): string {
  const raw = typeof input === "string" ? input.trim() : "";
  if (!raw) return "";
  let path = raw;
  try {
    path = raw.startsWith("/") ? raw : new URL(raw).pathname;
  } catch {
    /* giữ nguyên */
  }
  return scrubText(path.split(/[?#]/)[0], max);
}
