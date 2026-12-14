/**
 * Next.js gọi onRequestError cho mọi lỗi chưa được xử lý ở máy chủ (trang, route handler, server action, proxy).
 * Chỉ chạy ở runtime Node. Dùng routePath (mẫu như /library/[id]) thay vì URL thật để không ghi lại mã/token.
 */
export async function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routePath?: string; routeType?: string },
) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/monitoring/report");
  const e = err as { message?: string; stack?: string; digest?: string } | null;
  await reportError({
    source: "server",
    message: e?.message ?? String(err),
    stack: e?.stack,
    route: `${request.method} ${context.routePath ?? request.path}`,
    digest: e?.digest,
  });
}
