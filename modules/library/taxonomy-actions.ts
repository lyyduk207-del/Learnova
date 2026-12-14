"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import type { LibraryFormState } from "./actions";

const schema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên.").max(120),
  kind: z.string().trim().min(1, "Vui lòng nhập loại (ví dụ: Môn học, Khoa, Chủ đề).").max(40),
  scheme: z.enum(["school", "university", "open"]),
  parentId: z.string().uuid().nullable(),
});

/** Admin tự tạo cấp phân loại. Loại (kind) là văn bản tự do, không lập trình cứng. RLS chỉ cho admin ghi. */
export async function createTaxonomyNodeAction(_: LibraryFormState, formData: FormData): Promise<LibraryFormState> {
  const user = await requireUser("admin");
  const supabase = await createClient();
  if (!supabase) return { error: "Hệ thống chưa được kết nối." };

  const parent = String(formData.get("parentId") ?? "");
  const parsed = schema.safeParse({
    name: formData.get("name"),
    kind: formData.get("kind"),
    scheme: formData.get("scheme"),
    parentId: parent || null,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase.from("taxonomy_nodes").insert({
    name: parsed.data.name,
    kind: parsed.data.kind,
    scheme: parsed.data.scheme,
    parent_id: parsed.data.parentId,
    created_by: user.id,
  });
  if (error) return { error: "Không tạo được mục phân loại." };
  revalidatePath("/library");
  return { message: "Đã thêm mục phân loại." };
}

export async function deleteTaxonomyNodeAction(formData: FormData) {
  await requireUser("admin");
  const id = z.string().uuid().safeParse(formData.get("id"));
  const supabase = await createClient();
  if (!id.success || !supabase) return;
  // Xóa mềm. Tài liệu đang gắn vào mục này vẫn còn nhưng không còn hiển thị phân loại.
  await supabase.from("taxonomy_nodes").update({ deleted_at: new Date().toISOString() }).eq("id", id.data);
  revalidatePath("/library");
}
