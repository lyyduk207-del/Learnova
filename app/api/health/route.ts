import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/env";

/** Health check cho Render. Không đọc dữ liệu người dùng, không lộ giá trị cấu hình, chỉ báo đã cấu hình hay chưa. */
export function GET() {
  return NextResponse.json(
    { status: "ok", supabaseConfigured: getSupabaseConfig().configured },
    { headers: { "Cache-Control": "no-store" } },
  );
}
