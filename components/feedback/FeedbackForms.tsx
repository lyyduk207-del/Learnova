"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { ATTACHMENT_ACCEPT, MAX_FEEDBACK_FILES } from "@/modules/attachments/validation";
import { submitFeedbackAction, updateFeedbackAction, type FeedbackState } from "@/modules/feedback/actions";
import { KIND_LABEL, STATUS_LABEL } from "@/modules/feedback/labels";

const inputCls = "min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm focus:border-accent";

function Feedback({ state }: { state: FeedbackState }) {
  if (!state) return null;
  return state.error ? <StatusBanner level="danger" title={state.error} /> : state.message ? <StatusBanner level="success" title={state.message} /> : null;
}

export function SubmitFeedbackForm() {
  const [state, action, pending] = useActionState(submitFeedbackAction, undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state?.message && fileRef.current) fileRef.current.value = "";
  }, [state]);
  return (
    <form action={action} className="flex flex-col gap-3" key={state?.message ?? "f"}>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Loại
        <select name="kind" defaultValue="bug" className={inputCls}>
          {Object.entries(KIND_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Tiêu đề
        <input name="title" required minLength={3} maxLength={160} className={inputCls} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Mô tả (bạn đã làm gì, mong đợi gì, thấy gì)
        <textarea name="body" required minLength={5} maxLength={5000} rows={5} className={`${inputCls} py-2`} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Trang liên quan (không bắt buộc)
        <input name="pageUrl" maxLength={500} placeholder="/exams/…" className={inputCls} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Ảnh chụp màn hình / tệp đính kèm (không bắt buộc)
        <input ref={fileRef} type="file" name="files" multiple accept={ATTACHMENT_ACCEPT} className={`${inputCls} py-2 font-normal`} />
        <span className="text-xs font-normal text-plum-soft">Tối đa {MAX_FEEDBACK_FILES} tệp, mỗi tệp ≤ 10 MB (ảnh, PDF, Word, Excel, TXT…).</span>
      </label>
      <p className="text-xs text-plum-soft">Đừng dán mật khẩu hay thông tin cá nhân nhạy cảm vào báo cáo.</p>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang gửi…" : "Gửi báo cáo"}
      </Button>
    </form>
  );
}

export function TriageForm({ id, status, note }: { id: string; status: string; note: string | null }) {
  const [state, action, pending] = useActionState(updateFeedbackAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1 text-xs font-bold">
        Trạng thái
        <select name="status" defaultValue={status} className={inputCls}>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs font-bold">
        Phản hồi cho người gửi (người gửi sẽ thấy nội dung này)
        <input name="note" defaultValue={note ?? ""} maxLength={2000} className={inputCls} />
      </label>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Đang lưu…" : "Lưu"}
      </Button>
      {state && <span className="w-full text-xs">{state.error ?? state.message}</span>}
    </form>
  );
}
