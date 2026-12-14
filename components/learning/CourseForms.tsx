"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import {
  createCourseAction,
  addChapterAction,
  addLessonAction,
  updateLessonAction,
  type LearningFormState,
} from "@/modules/learning/actions";

const inputCls =
  "min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm placeholder:text-plum-soft/60 focus:border-accent";

function Feedback({ state }: { state: LearningFormState }) {
  if (!state) return null;
  return (
    <>
      {state.error && <StatusBanner level="danger" title={state.error} />}
      {state.message && <StatusBanner level="success" title={state.message} />}
    </>
  );
}

export function CreateCourseForm() {
  const [state, action, pending] = useActionState(createCourseAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-bold">
        Tên khóa học
        <input name="title" required maxLength={160} className={inputCls} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Mô tả
        <textarea name="description" rows={3} maxLength={4000} className={`${inputCls} py-2`} />
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang tạo…" : "Tạo khóa học (bản nháp)"}
      </Button>
    </form>
  );
}

export function AddChapterForm({ courseId }: { courseId: string }) {
  const [state, action, pending] = useActionState(addChapterAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="courseId" value={courseId} />
      <label className="flex flex-col gap-1 text-sm font-bold">
        Tên chương
        <input name="title" required maxLength={160} className={inputCls} />
      </label>
      <Feedback state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Đang thêm…" : "Thêm chương"}
      </Button>
    </form>
  );
}

export function AddLessonForm({ courseId, chapters }: { courseId: string; chapters: { id: string; title: string }[] }) {
  const [state, action, pending] = useActionState(addLessonAction, undefined);
  if (chapters.length === 0) return <p className="text-sm text-plum-soft">Hãy thêm một chương trước khi thêm bài học.</p>;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="courseId" value={courseId} />
      <label className="flex flex-col gap-1 text-sm font-bold">
        Chương
        <select name="chapterId" className={inputCls} defaultValue={chapters[chapters.length - 1].id}>
          {chapters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Tên bài học
        <input name="title" required maxLength={160} className={inputCls} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Nội dung (văn bản thường)
        <textarea name="body" rows={6} maxLength={50000} className={`${inputCls} py-2`} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Liên kết kèm theo (video, Canva, tài liệu…)
        <input name="url" type="url" className={inputCls} placeholder="https://" />
      </label>
      <Feedback state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Đang thêm…" : "Thêm bài học"}
      </Button>
    </form>
  );
}

export function EditLessonForm(props: { courseId: string; lessonId: string; title: string; body: string; url: string }) {
  const [state, action, pending] = useActionState(updateLessonAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="courseId" value={props.courseId} />
      <input type="hidden" name="lessonId" value={props.lessonId} />
      <label className="flex flex-col gap-1 text-sm font-bold">
        Tên bài học
        <input name="title" required maxLength={160} defaultValue={props.title} className={inputCls} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Nội dung (văn bản thường)
        <textarea name="body" rows={12} maxLength={50000} defaultValue={props.body} className={`${inputCls} py-2`} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Liên kết kèm theo (http hoặc https)
        <input name="url" maxLength={2000} defaultValue={props.url} className={inputCls} />
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang lưu…" : "Lưu bài học"}
      </Button>
    </form>
  );
}
