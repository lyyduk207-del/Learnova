"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  key: z.enum(["ai.enabled", "ai.paid_services_allowed", "registration.open", "upload.max_mb"]),
  value: z.string().min(1).max(20),
});

export type SettingState = { error?: string; message?: string } | undefined;

export async function updateSystemSettingAction(_: SettingState, formData: FormData): Promise<SettingState> {
  const actor = await requireUser("super_admin");
  const parsed = schema.safeParse({ key: formData.get("key"), value: formData.get("value") });
  if (!parsed.success) return { error: "Dữ liệu cài đặt không hợp lệ." };

  let value: boolean | number;
  if (parsed.data.key === "upload.max_mb") {
    const n = Number(parsed.data.value);
    if (!Number.isInteger(n) || n < 1 || n > 25) return { error: "Giới hạn tải lên phải từ 1 đến 25 MB (25 MB là trần của kho lưu trữ)." };
    value = n;
  } else {
    if (parsed.data.value !== "true" && parsed.data.value !== "false") return { error: "Giá trị bật/tắt không hợp lệ." };
    value = parsed.data.value === "true";
  }

  const supabase = await createClient();
  if (!supabase) return { error: "Hệ thống chưa được kết nối Supabase." };
  const { error } = await supabase.from("system_settings").update({ value, updated_by: actor.id }).eq("key", parsed.data.key);
  if (error) return { error: "Không thể lưu cài đặt. Hãy kiểm tra migration và quyền cơ sở dữ liệu." };
  await supabase.from("audit_logs").insert({
    actor_id: actor.id,
    action: "system.setting_updated",
    entity_type: "system_setting",
    entity_id: parsed.data.key,
    metadata: { value },
  });
  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  return { message: "Đã lưu cài đặt hệ thống." };
}
