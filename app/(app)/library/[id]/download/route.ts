import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { mfaSatisfied } from "@/lib/auth/mfa";

/**
 * Tải xuống bằng signed URL ngắn hạn (60 giây). Quyền được kiểm tra bởi RLS:
 * người dùng chỉ đọc được phiên bản của tài liệu họ có quyền thấy.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  if (!supabase) return new NextResponse("Hệ thống chưa được kết nối.", { status: 503 });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/login", request.url));
  if (!(await mfaSatisfied(supabase))) return NextResponse.redirect(new URL("/login/mfa", request.url));

  const requestedVersion = Number(request.nextUrl.searchParams.get("version"));
  const hasVersion = Number.isInteger(requestedVersion) && requestedVersion > 0;
  let versionQuery = supabase.from("document_versions").select("storage_path, file_name")
    .eq("document_id", id);
  if (hasVersion) versionQuery = versionQuery.eq("version_no", requestedVersion);
  const { data: version } = await versionQuery.order("version_no", { ascending: false }).limit(1).maybeSingle();
  if (!version) return new NextResponse("Not found", { status: 404 });

  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUrl(version.storage_path, 60, { download: version.file_name });
  if (error || !data) return new NextResponse("Không tạo được liên kết tải xuống.", { status: 403 });

  return NextResponse.redirect(data.signedUrl);
}
