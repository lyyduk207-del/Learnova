"use client";

/** Báo lỗi từ trình duyệt về /api/client-error. Chống ồn: tối đa 5 báo cáo mỗi lần tải trang, mỗi thông điệp một lần. */
const seen = new Set<string>();
const MAX_PER_PAGE = 5;

export function reportClientError(err: { message?: string; stack?: string; digest?: string } | null | undefined) {
  try {
    const message = (err?.message || "Lỗi không rõ").slice(0, 1000);
    if (seen.has(message) || seen.size >= MAX_PER_PAGE) return;
    seen.add(message);
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, stack: err?.stack?.slice(0, 8000), digest: err?.digest, route: window.location.pathname }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* không bao giờ để việc báo lỗi gây lỗi mới */
  }
}
