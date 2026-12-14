import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { mfaSatisfied } from "@/lib/auth/mfa";

/** Mở PDF/ảnh trong trình duyệt bằng signed URL ngắn hạn; RLS quyết định quyền đọc. */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  if (!supabase) return new NextResponse("Hệ thống chưa được kết nối.", { status: 503 });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/login", request.url));
  if (!(await mfaSatisfied(supabase))) return NextResponse.redirect(new URL("/login/mfa", request.url));
  const { data: version } = await supabase.from("document_versions")
    .select("storage_path, mime_type").eq("document_id", id)
    .order("version_no", { ascending: false }).limit(1).maybeSingle();
  if (!version || !(version.mime_type === "application/pdf" || version.mime_type.startsWith("image/"))) {
    return new NextResponse("Chỉ hỗ trợ xem trước PDF và hình ảnh.", { status: 415 });
  }
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(version.storage_path, 60);
  if (error || !data) return new NextResponse("Không tạo được liên kết xem trước.", { status: 403 });
  return NextResponse.redirect(data.signedUrl);
}
