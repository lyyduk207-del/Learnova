"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { ATTACHMENT_ACCEPT, MAX_SUBMISSION_FILES } from "@/modules/attachments/validation";
import {
  createClassAction,
  joinClassAction,
  createPostAction,
  createAssignmentAction,
  submitAssignmentAction,
  gradeSubmissionAction,
  type ClassState,
} from "@/modules/classes/actions";

const inputCls = "min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm focus:border-accent";
const labelCls = "flex flex-col gap-1 text-sm font-bold";

function Feedback({ state }: { state: ClassState }) {
  if (!state) return null;
  return state.error ? <StatusBanner level="danger" title={state.error} /> : state.message ? <StatusBanner level="success" title={state.message} /> : null;
}

export function CreateClassForm() {
  const [state, action, pending] = useActionState(createClassAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={labelCls}>
        Tên lớp
        <input name="name" required maxLength={160} className={inputCls} />
      </label>
      <label className={labelCls}>
        Mô tả
        <textarea name="description" rows={2} maxLength={2000} className={`${inputCls} py-2`} />
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang tạo…" : "Tạo lớp"}
      </Button>
    </form>
  );
}

export function JoinClassForm() {
  const [state, action, pending] = useActionState(joinClassAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={labelCls}>
        Mã lớp do giáo viên cung cấp
        <input name="code" required maxLength={40} autoComplete="off" className={`${inputCls} font-mono uppercase`} />
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang tham gia…" : "Tham gia lớp"}
      </Button>
    </form>
  );
}

export function PostForm({ classId }: { classId: string }) {
  const [state, action, pending] = useActionState(createPostAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3" key={state?.message ?? "p"}>
      <input type="hidden" name="classId" value={classId} />
      <label className={labelCls}>
        Chia sẻ với lớp
        <textarea name="body" required rows={3} maxLength={5000} className={`${inputCls} py-2`} />
      </label>
      <Feedback state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Đang đăng…" : "Đăng bài"}
      </Button>
    </form>
  );
}

export function AssignmentForm({ classId }: { classId: string }) {
  const [state, action, pending] = useActionState(createAssignmentAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3" key={state?.message ?? "a"}>
      <input type="hidden" name="classId" value={classId} />
      <label className={labelCls}>
        Tên bài tập
        <input name="title" required maxLength={160} className={inputCls} />
      </label>
      <label className={labelCls}>
        Yêu cầu
        <textarea name="instructions" rows={3} maxLength={10000} className={`${inputCls} py-2`} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>
          Điểm tối đa
          <input name="maxPoints" type="number" min={1} max={1000} step={0.5} defaultValue={10} className={inputCls} />
        </label>
        <label className={labelCls}>
          Hạn nộp (giờ Việt Nam)
          <input name="dueAt" type="datetime-local" className={inputCls} />
        </label>
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang giao…" : "Giao bài tập"}
      </Button>
    </form>
  );
}

export function SubmitForm({ classId, assignmentId, current, locked }: { classId: string; assignmentId: string; current: string; locked: boolean }) {
  const [state, action, pending] = useActionState(submitAssignmentAction, undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  // Sau khi nộp thành công, xóa danh sách tệp đã chọn để không nộp trùng ở lần bấm tiếp theo.
  useEffect(() => {
    if (state?.message && fileRef.current) fileRef.current.value = "";
  }, [state]);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <label className={labelCls}>
        Bài làm của bạn (văn bản)
        <textarea name="content" rows={8} maxLength={20000} defaultValue={current} disabled={locked} className={`${inputCls} py-2`} />
      </label>
      <label className={labelCls}>
        Tệp đính kèm (không bắt buộc)
        <input ref={fileRef} type="file" name="files" multiple accept={ATTACHMENT_ACCEPT} disabled={locked} className={`${inputCls} py-2 font-normal`} />
        <span className="text-xs font-normal text-plum-soft">
          Tối đa {MAX_SUBMISSION_FILES} tệp, mỗi tệp ≤ 10 MB, tổng ≤ 20 MB. Nhận PDF, Word, PowerPoint, Excel, CSV, TXT, ảnh JPG/PNG/WEBP. Có thể nộp chỉ bằng tệp.
        </span>
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending || locked}>
        {locked ? "Đã chấm, không thể nộp lại" : pending ? "Đang nộp…" : current ? "Nộp lại" : "Nộp bài"}
      </Button>
    </form>
  );
}

export function GradeForm(props: { classId: string; assignmentId: string; submissionId: string; max: number; score: number | null; feedback: string | null }) {
  const [state, action, pending] = useActionState(gradeSubmissionAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="classId" value={props.classId} />
      <input type="hidden" name="assignmentId" value={props.assignmentId} />
      <input type="hidden" name="submissionId" value={props.submissionId} />
      <div className="flex flex-wrap items-end gap-3">
        <label className={labelCls}>
          Điểm (tối đa {props.max})
          <input name="score" type="number" min={0} max={props.max} step={0.25} required defaultValue={props.score ?? undefined} className={`${inputCls} w-28`} />
        </label>
        <label className={`${labelCls} min-w-48 flex-1`}>
          Nhận xét
          <input name="feedback" maxLength={2000} defaultValue={props.feedback ?? ""} className={inputCls} />
        </label>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu điểm"}
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
