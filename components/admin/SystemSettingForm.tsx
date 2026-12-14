"use client";

import { useActionState } from "react";
import { updateSystemSettingAction } from "@/modules/access/system-actions";
import { Button } from "@/components/ui/Button";

export function SystemSettingForm({ settingKey, value, label, description, kind }: {
  settingKey: "ai.enabled" | "ai.paid_services_allowed" | "registration.open" | "upload.max_mb";
  value: boolean | number;
  label: string;
  description: string;
  kind: "toggle" | "number";
}) {
  const [state, action, pending] = useActionState(updateSystemSettingAction, undefined);
  return <form action={action} className="flex flex-col gap-3 rounded-2xl border border-blush p-4 sm:flex-row sm:items-center sm:justify-between">
    <input type="hidden" name="key" value={settingKey} />
    <div className="min-w-0"><p className="font-bold">{label}</p><p className="mt-1 text-sm text-plum-soft">{description}</p></div>
    <div className="flex shrink-0 items-center gap-3">
      {kind === "toggle" ? <select name="value" defaultValue={String(value)} className="rounded-xl border-2 border-blush bg-white px-3 py-2 text-sm"><option value="true">Bật</option><option value="false">Tắt</option></select> : <input name="value" type="number" min="1" max="500" defaultValue={Number(value)} className="w-24 rounded-xl border-2 border-blush bg-white px-3 py-2 text-sm" />}
      <Button type="submit" disabled={pending}>{pending ? "Đang lưu…" : "Lưu"}</Button>
    </div>
    {state?.error && <p role="alert" className="basis-full text-sm font-semibold text-danger">{state.error}</p>}
    {state?.message && <p role="status" className="basis-full text-sm font-semibold text-success">{state.message}</p>}
  </form>;
}
