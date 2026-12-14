"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { checkUploadFile, cleanExtractedText, isExtractableText, parseKeywords, safeFileName, uploadLimitBytes } from "./validation";

export type LibraryFormState = { error?: string; message?: string; details?: string[] } | undefined;

const NOT_CONNECTED = "Hệ thống chưa được kết nối.";
const MAX_FILES_PER_BATCH = 20;

/** Giới hạn dung lượng hiện hành từ cài đặt hệ thống (upload.max_mb); lỗi/chưa chạy migration 0012 → mặc định 25 MB. */
async function currentUploadLimit(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>) {
  const { data } = await supabase.rpc("upload_max_mb");
  return uploadLimitBytes(data);
}

const metaSchema = z.object({
  nodeId: z.string().uuid().nullable(),
  keywords: z.array(z.string()),
});

function readMeta(formData: FormData) {
  const rawNode = String(formData.get("nodeId") ?? "");
  return metaSchema.safeParse({
    nodeId: rawNode ? rawNode : null,
    keywords: parseKeywords(String(formData.get("keywords") ?? "")),
  });
}

/** Tải lên một hoặc nhiều tệp. Mỗi tệp thành một tài liệu riêng tư, phiên bản 1. */
export async function uploadDocumentsAction(_: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  const user = await requireUser();
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };

  const meta = readMeta(formData);
  if (!meta.success) return { error: "Thư mục phân loại không hợp lệ." };

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { error: "Hãy chọn ít nhất một tệp." };
  if (files.length > MAX_FILES_PER_BATCH) return { error: `Mỗi lần tải tối đa ${MAX_FILES_PER_BATCH} tệp.` };

  // Kiểm tra toàn bộ trước khi tải để không tải dở dang.
  const limitBytes = await currentUploadLimit(supabase);
  const problems: string[] = [];
  for (const f of files) {
    const c = checkUploadFile(f, limitBytes);
    if (!c.ok) problems.push(c.error);
  }
  if (problems.length) return { error: "Có tệp không hợp lệ, chưa tải tệp nào.", details: problems };

  const titleOverride = files.length === 1 ? String(formData.get("title") ?? "").trim().slice(0, 200) : "";
  const failed: string[] = [];
  let okCount = 0;

  for (const file of files) {
    const title = titleOverride || file.name.replace(/\.[^.]+$/, "").slice(0, 200) || "Tài liệu";
    const { data: doc, error: docErr } = await supabase
      .from("documents")
      .insert({
        owner_id: user.id,
        title,
        source_type: "file",
        taxonomy_node_id: meta.data.nodeId,
        keywords: meta.data.keywords,
        current_version_no: 1,
      })
      .select("id")
      .single();
    if (docErr || !doc) {
      failed.push(`${file.name}: không tạo được bản ghi.`);
      continue;
    }

    const path = `${user.id}/${doc.id}/v1-${safeFileName(file.name)}`;
    const { error: upErr } = await supabase.storage.from("documents").upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (upErr) {
      // Không để lại bản ghi "ma" không có tệp.
      await supabase.from("documents").update({ deleted_at: new Date().toISOString() }).eq("id", doc.id);
      failed.push(`${file.name}: tải lên Storage thất bại.`);
      continue;
    }

    const { error: verErr } = await supabase.from("document_versions").insert({
      document_id: doc.id,
      version_no: 1,
      storage_path: path,
      file_name: file.name,
      mime_type: file.type,
      size_bytes: file.size,
      uploaded_by: user.id,
    });
    if (verErr) {
      await supabase.storage.from("documents").remove([path]);
      await supabase.from("documents").update({ deleted_at: new Date().toISOString() }).eq("id", doc.id);
      failed.push(`${file.name}: không ghi được phiên bản.`);
      continue;
    }
    // Trích xuất văn bản trực tiếp từ TXT/CSV; không giả vờ OCR PDF/Office.
    if (isExtractableText(file)) {
      const extracted = cleanExtractedText(await file.text());
      const { error: exErr } = await supabase.from("documents").update({ extracted_text: extracted }).eq("id", doc.id);
      // Tệp đã lưu thành công; chỉ việc lập chỉ mục tìm kiếm thất bại nên báo rõ thay vì im lặng.
      if (exErr) failed.push(`${file.name}: đã tải lên nhưng chưa lập được chỉ mục tìm kiếm nội dung.`);
    }
    okCount++;
  }

  revalidatePath("/library");
  if (okCount === 0) return { error: "Không tải được tệp nào.", details: failed };
  return {
    message: `Đã tải lên ${okCount}/${files.length} tệp.`,
    details: failed.length ? failed : undefined,
  };
}

const linkSchema = z.object({
  title: z.string().trim().min(1, "Vui lòng nhập tiêu đề.").max(200),
  url: z
    .string()
    .trim()
    .max(2000)
    .url("Liên kết không hợp lệ.")
    .refine((u) => /^https?:\/\//i.test(u), "Chỉ chấp nhận liên kết http/https."),
});

/** Thêm liên kết ngoài (Canva, Google Drive, trang học tập...). */
export async function addLinkAction(_: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  const user = await requireUser();
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };

  const parsed = linkSchema.safeParse({ title: formData.get("title"), url: formData.get("url") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const meta = readMeta(formData);
  if (!meta.success) return { error: "Thư mục phân loại không hợp lệ." };

  const { error } = await supabase.from("documents").insert({
    owner_id: user.id,
    title: parsed.data.title,
    source_type: "link",
    external_url: parsed.data.url,
    taxonomy_node_id: meta.data.nodeId,
    keywords: meta.data.keywords,
  });
  if (error) return { error: "Không lưu được liên kết." };
  revalidatePath("/library");
  return { message: "Đã lưu liên kết." };
}

const idSchema = z.string().uuid();

/** Xóa mềm: chỉ đặt deleted_at, có thể khôi phục. RLS giới hạn ở tài liệu của chính chủ (hoặc admin). */
export async function trashDocumentAction(formData: FormData) {
  await requireUser();
  const id = idSchema.safeParse(formData.get("id"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.from("documents").update({ deleted_at: new Date().toISOString() }).eq("id", id.data);
  revalidatePath("/library");
}

export async function restoreDocumentAction(formData: FormData) {
  await requireUser();
  const id = idSchema.safeParse(formData.get("id"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  await supabase.from("documents").update({ deleted_at: null }).eq("id", id.data);
  revalidatePath("/library");
}

const documentMetaSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1, "Tiêu đề không được để trống.").max(200),
  description: z.string().trim().max(2000),
  nodeId: z.string().uuid().nullable(),
  keywords: z.array(z.string()).max(20),
});

/** Cập nhật metadata của tài liệu cá nhân; RLS vẫn là lớp phân quyền cuối cùng. */
export async function updateDocumentAction(_: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  await requireUser();
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const rawNode = String(formData.get("nodeId") ?? "");
  const parsed = documentMetaSchema.safeParse({
    id: formData.get("id"), title: formData.get("title"), description: formData.get("description") ?? "",
    nodeId: rawNode || null, keywords: parseKeywords(String(formData.get("keywords") ?? "")),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Thông tin không hợp lệ." };
  const { id, ...values } = parsed.data;
  const { error } = await supabase.from("documents").update({
    title: values.title, description: values.description || null,
    taxonomy_node_id: values.nodeId, keywords: values.keywords,
  }).eq("id", id);
  if (error) return { error: "Không cập nhật được tài liệu. Hãy kiểm tra quyền truy cập." };
  revalidatePath("/library");
  return { message: "Đã cập nhật thông tin tài liệu." };
}

/** Tạo phiên bản mới, không ghi đè tệp cũ. Giới hạn và allowlist dùng chung với tải lên ban đầu. */
export async function uploadDocumentVersionAction(_: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  const user = await requireUser();
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONNECTED };
  const id = idSchema.safeParse(formData.get("id"));
  const file = formData.get("file");
  if (!id.success || !(file instanceof File) || file.size === 0) return { error: "Hãy chọn tài liệu và tệp phiên bản mới." };
  const checked = checkUploadFile(file, await currentUploadLimit(supabase));
  if (!checked.ok) return { error: checked.error };
  const { data: doc, error: docError } = await supabase.from("documents")
    .select("id, owner_id, current_version_no, source_type").eq("id", id.data).eq("owner_id", user.id).is("deleted_at", null).maybeSingle();
  if (docError || !doc || doc.source_type !== "file") return { error: "Không tìm thấy tài liệu hoặc bạn không có quyền cập nhật." };
  const nextVersion = Number(doc.current_version_no ?? 0) + 1;
  const path = `${user.id}/${doc.id}/v${nextVersion}-${safeFileName(file.name)}`;
  const { error: uploadError } = await supabase.storage.from("documents").upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) return { error: "Không tải được phiên bản mới lên kho lưu trữ." };
  const { error: versionError } = await supabase.from("document_versions").insert({
    document_id: doc.id, version_no: nextVersion, storage_path: path,
    file_name: file.name, mime_type: file.type || "application/octet-stream", size_bytes: file.size, uploaded_by: user.id,
  });
  if (versionError) {
    await supabase.storage.from("documents").remove([path]);
    return { error: "Không lưu được lịch sử phiên bản; tệp tải lên đã được dọn." };
  }
  // Văn bản trích xuất luôn phải khớp phiên bản hiện tại: phiên bản không phải TXT/CSV thì xóa văn bản cũ,
  // nếu không tìm kiếm và phân tích AI sẽ dùng nội dung của phiên bản đã lỗi thời.
  const extractedText = isExtractableText(file) ? cleanExtractedText(await file.text()) : "";
  const updateValues = { current_version_no: nextVersion, extracted_text: extractedText };
  const { error: updateError } = await supabase.from("documents").update(updateValues).eq("id", doc.id).eq("owner_id", user.id);
  if (updateError) return { error: "Phiên bản đã được lưu nhưng chưa cập nhật được số phiên bản hiện tại. Vui lòng tải lại trang và kiểm tra lịch sử." };
  revalidatePath("/library");
  return { message: `Đã lưu phiên bản ${nextVersion}.` };
}

/** Chỉ giáo viên trở lên được bật chia sẻ; trigger ở DB cũng kiểm tra lại quyền. */
export async function setDocumentVisibilityAction(formData: FormData) {
  await requireUser("teacher");
  const id = idSchema.safeParse(formData.get("id"));
  const visibility = z.enum(["private", "shared"]).safeParse(formData.get("visibility"));
  const supabase = await createClient();
  if (!id.success || !visibility.success || !supabase) return;
  await supabase.from("documents").update({ visibility: visibility.data }).eq("id", id.data);
  revalidatePath("/library");
}
