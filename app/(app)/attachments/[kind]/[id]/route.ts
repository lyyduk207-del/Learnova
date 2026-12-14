import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { mfaSatisfied } from "@/lib/auth/mfa";

/**
 * Tải tệp đính kèm bằng signed URL ngắn hạn (60 giây). Quyền do RLS quyết định: người nộp/người gửi,
 * giáo viên quản lý bài tập, hoặc quản trị viên (với tệp góp ý). Luôn tải xuống dạng "attachment".
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await ctx.params;
  const k = z.enum(["submission", "feedback"]).safeParse(kind);
  if (!k.success || !z.string().uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  if (!supabase) return new NextResponse("Hệ thống chưa được kết nối.", { status: 503 });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/login", request.url));
  if (!(await mfaSatisfied(supabase))) return NextResponse.redirect(new URL("/login/mfa", request.url));

  const { data: file } = await supabase
    .from(k.data === "submission" ? "submission_files" : "feedback_files")
    .select("storage_path, file_name")
    .eq("id", id)
    .maybeSingle();
  if (!file) return new NextResponse("Not found", { status: 404 });

  const { data, error } = await supabase.storage.from("attachments").createSignedUrl(file.storage_path, 60, { download: file.file_name });
  if (error || !data) return new NextResponse("Không tạo được liên kết tải xuống.", { status: 403 });
  return NextResponse.redirect(data.signedUrl);
}
