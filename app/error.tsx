"use client";

import Link from "next/link";
import { useEffect } from "react";
import { reportClientError } from "@/lib/monitoring/client";

/** Giao diện khi một trang gặp lỗi không lường trước. Lỗi được báo về nhật ký lỗi để quản trị viên xem. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-extrabold">Có lỗi xảy ra</h1>
      <p className="text-sm text-plum-soft">Rất tiếc, trang này gặp sự cố. Lỗi đã được ghi lại để đội ngũ xử lý. Bạn có thể thử lại hoặc quay về trang chủ.</p>
      {error.digest && <p className="text-xs text-plum-soft">Mã lỗi: {error.digest}</p>}
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="min-h-11 rounded-2xl bg-accent px-5 py-3 text-sm font-bold text-white">
          Thử lại
        </button>
        <Link href="/dashboard" className="inline-flex min-h-11 items-center rounded-2xl border-2 border-blush bg-white px-5 py-3 text-sm font-bold">
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
