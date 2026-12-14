/**
 * Content-Security-Policy dùng nonce theo từng request (Next.js tự gắn nonce cho script của nó khi đọc header này).
 * - script: chỉ 'self' + nonce + strict-dynamic. Không có 'unsafe-inline' cho script.
 * - style: cho phép 'unsafe-inline' vì React dùng thuộc tính style="…" (ví dụ thanh tiến độ). Đây là đánh đổi có chủ ý.
 * - connect: 'self' + Supabase (nếu đã cấu hình) cho các lệnh gọi từ trình duyệt.
 */
export function buildCsp(opts: { nonce: string; isDev: boolean; supabaseUrl?: string }): string {
  let supabaseOrigin = "";
  let supabaseWs = "";
  try {
    if (opts.supabaseUrl) {
      const u = new URL(opts.supabaseUrl);
      supabaseOrigin = u.origin;
      supabaseWs = `${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}`;
    }
  } catch {
    // URL cấu hình sai: bỏ qua, chỉ cho phép 'self'.
  }
  const connect = ["'self'", supabaseOrigin, supabaseWs].filter(Boolean).join(" ");
  const img = ["'self'", "blob:", "data:", supabaseOrigin].filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${opts.nonce}' 'strict-dynamic'${opts.isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${img}`,
    "font-src 'self'",
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "worker-src 'self'",
    "manifest-src 'self'",
    ...(opts.isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function newNonce(): string {
  return btoa(crypto.randomUUID());
}
