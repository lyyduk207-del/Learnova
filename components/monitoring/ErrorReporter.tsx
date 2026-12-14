"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/monitoring/client";

/** Bắt lỗi JavaScript không được xử lý và promise bị từ chối ở trình duyệt (ngoài các error boundary của React). */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      // Bỏ qua nhiễu không phải lỗi của ứng dụng: script bên thứ ba/tiện ích trình duyệt, ResizeObserver.
      if (!ev.message || ev.message === "Script error." || /ResizeObserver loop/i.test(ev.message)) return;
      if (ev.filename && !ev.filename.startsWith(window.location.origin)) return;
      reportClientError({ message: ev.message, stack: ev.error instanceof Error ? ev.error.stack : undefined });
    };
    const onRejection = (ev: PromiseRejectionEvent) => {
      const r = ev.reason;
      reportClientError({ message: r instanceof Error ? r.message : `Promise bị từ chối: ${String(r)}`, stack: r instanceof Error ? r.stack : undefined });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
