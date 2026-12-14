import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { reportError } from "@/lib/monitoring/report";

const MAX_BODY = 12_000;
const schema = z.object({
  message: z.string().max(1000),
  stack: z.string().max(8000).optional(),
  route: z.string().max(500).optional(),
  digest: z.string().max(100).optional(),
});

/**
 * Nhận báo cáo lỗi từ trình duyệt. Công khai (lỗi ở trang đăng nhập cũng cần ghi) nên chỉ nhận cùng nguồn,
 * giới hạn kích thước, và database tự giới hạn số lỗi mới mỗi phút. Luôn trả 204 để không lộ gì cho kẻ thăm dò.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin) {
    let host = "";
    try {
      host = new URL(origin).host;
    } catch {
      return new NextResponse(null, { status: 204 });
    }
    const allowed = [request.headers.get("host"), request.headers.get("x-forwarded-host")].filter(Boolean);
    if (!allowed.includes(host)) return new NextResponse(null, { status: 204 });
  }
  const raw = await request.text().catch(() => "");
  if (!raw || raw.length > MAX_BODY) return new NextResponse(null, { status: 204 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return new NextResponse(null, { status: 204 });
  await reportError({ source: "client", ...parsed.data });
  return new NextResponse(null, { status: 204 });
}
