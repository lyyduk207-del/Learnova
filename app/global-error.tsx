"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/monitoring/client";

/** Lỗi ở chính layout gốc. Thay thế cả <html>, nên dùng style nội tuyến (CSS toàn cục có thể chưa được nạp). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);
  return (
    <html lang="vi">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#fff8f5", color: "#5b4652" }}>
        <main style={{ maxWidth: 420, margin: "0 auto", minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>Có lỗi nghiêm trọng</h1>
          <p style={{ fontSize: 14, margin: 0 }}>Ứng dụng gặp sự cố khi tải. Lỗi đã được ghi lại. Hãy thử tải lại trang.</p>
          <button type="button" onClick={reset} style={{ minHeight: 44, padding: "12px 20px", borderRadius: 16, border: 0, background: "#bd7188", color: "#fff", fontWeight: 700, fontSize: 14 }}>
            Thử lại
          </button>
        </main>
      </body>
    </html>
  );
}
