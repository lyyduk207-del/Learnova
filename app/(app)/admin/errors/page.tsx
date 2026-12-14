import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, StatusBanner } from "@/components/ui/Card";
import { purgeResolvedErrorsAction, setErrorResolvedAction } from "@/modules/monitoring/actions";

export const metadata: Metadata = { title: "Nhật ký lỗi" };

type Row = {
  id: number;
  source: "server" | "client";
  message: string;
  stack: string | null;
  route: string | null;
  digest: string | null;
  occurrences: number;
  first_seen: string;
  last_seen: string;
  resolved_at: string | null;
};
const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function ErrorLogPage() {
  await requireUser("admin");
  const supabase = await createClient();
  const { data, error } = supabase
    ? await supabase
        .from("error_logs")
        .select("id, source, message, stack, route, digest, occurrences, first_seen, last_seen, resolved_at")
        .order("last_seen", { ascending: false })
        .limit(200)
    : { data: null, error: null };
  const rows = (data ?? []) as Row[];
  const open = rows.filter((r) => !r.resolved_at);
  const done = rows.length - open.length;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <Link href="/admin" className="text-sm font-bold text-accent-dark underline">← Quản trị</Link>
        <h1 className="mt-1 text-2xl font-extrabold">Nhật ký lỗi</h1>
        <p className="text-sm text-plum-soft">
          Lỗi ở máy chủ và trình duyệt, gộp theo thông điệp + trang. Một lỗi lặp lại chỉ tăng bộ đếm; lỗi đã xử lý mà xuất hiện lại sẽ tự mở lại.
          Email và token đã được ẩn trước khi lưu. Bản đầy đủ vẫn có trong Render Logs.
        </p>
      </header>
      {!supabase && <StatusBanner level="warning" title="Chưa kết nối Supabase">Cần cấu hình để xem nhật ký lỗi.</StatusBanner>}
      {error && <StatusBanner level="danger" title="Không tải được nhật ký lỗi">Hãy chắc chắn đã chạy migration 0013_attachments_and_error_logs.sql.</StatusBanner>}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="rounded-full bg-pink px-3 py-1 font-bold">Chưa xử lý: {open.length}</span>
        <span className="rounded-full bg-mauve px-3 py-1 font-bold">Đã xử lý: {done}</span>
        {done > 0 && (
          <form action={purgeResolvedErrorsAction}>
            <button type="submit" className="min-h-9 rounded-xl border-2 border-blush bg-white px-3 text-xs font-bold">Xóa các lỗi đã xử lý</button>
          </form>
        )}
      </div>

      {supabase && !error && rows.length === 0 && <Card><p className="text-sm text-plum-soft">Chưa có lỗi nào được ghi nhận. 🎉</p></Card>}

      {rows.map((r) => (
        <Card key={r.id} className={r.resolved_at ? "!p-4 opacity-70" : "!p-4"}>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-mauve px-3 py-1 font-bold">{r.source === "server" ? "Máy chủ" : "Trình duyệt"}</span>
            <span className="rounded-full bg-pink px-3 py-1 font-bold">{r.occurrences} lần</span>
            {r.resolved_at && <span className="rounded-full bg-cream px-3 py-1 font-bold">Đã xử lý</span>}
            <span className="text-plum-soft">Gần nhất {fmt(r.last_seen)}</span>
          </div>
          <p className="mt-2 break-words font-bold">{r.message}</p>
          {r.route && <p className="mt-1 break-all text-xs text-plum-soft">{r.route}</p>}
          <p className="text-xs text-plum-soft">Lần đầu {fmt(r.first_seen)}{r.digest ? ` · mã ${r.digest}` : ""}</p>
          {r.stack && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-bold text-accent-dark">Xem stack trace</summary>
              <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-cream p-2 text-xs">{r.stack}</pre>
            </details>
          )}
          <form action={setErrorResolvedAction} className="mt-3">
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="resolved" value={r.resolved_at ? "false" : "true"} />
            <button type="submit" className="min-h-9 rounded-xl bg-accent px-3 text-xs font-bold text-white">
              {r.resolved_at ? "Mở lại" : "Đánh dấu đã xử lý"}
            </button>
          </form>
        </Card>
      ))}
    </div>
  );
}
