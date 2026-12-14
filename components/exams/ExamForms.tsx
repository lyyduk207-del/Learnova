"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import {
  createBankAction,
  createQuestionAction,
  updateQuestionAction,
  importQuestionsAction,
  createExamAction,
  setExamStatusAction,
  addRandomQuestionsAction,
  gradeEssayAction,
  type ExamFormState,
} from "@/modules/exams/actions";
import { LEVELS, LEVEL_LABEL, QUESTION_TYPES, TYPE_HINT, TYPE_LABEL, type Level, type QuestionType } from "@/modules/exams/questions";

const inputCls =
  "min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm placeholder:text-plum-soft/60 focus:border-accent";
const labelCls = "flex flex-col gap-1 text-sm font-bold";

function Feedback({ state }: { state: ExamFormState }) {
  if (!state) return null;
  return (
    <>
      {state.error && <StatusBanner level="danger" title={state.error} />}
      {state.message && <StatusBanner level="success" title={state.message} />}
    </>
  );
}

export function CreateBankForm() {
  const [state, action, pending] = useActionState(createBankAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={labelCls}>
        Tên ngân hàng câu hỏi
        <input name="title" required maxLength={160} className={inputCls} />
      </label>
      <label className={labelCls}>
        Mô tả
        <textarea name="description" rows={2} maxLength={2000} className={`${inputCls} py-2`} />
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang tạo…" : "Tạo ngân hàng"}
      </Button>
    </form>
  );
}

export function CreateQuestionForm({ bankId }: { bankId: string }) {
  const [state, action, pending] = useActionState(createQuestionAction, undefined);
  const [type, setType] = useState<QuestionType>("single");
  return (
    <form action={action} className="flex flex-col gap-3" key={state?.message ?? "form"}>
      <input type="hidden" name="bankId" value={bankId} />
      <label className={labelCls}>
        Loại câu hỏi
        <select name="type" value={type} onChange={(e) => setType(e.target.value as QuestionType)} className={inputCls}>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </label>
      <label className={labelCls}>
        Nội dung câu hỏi
        <textarea name="content" required rows={3} maxLength={5000} className={`${inputCls} py-2`} />
      </label>

      {type === "true_false" ? (
        <label className={labelCls}>
          Đáp án đúng
          <select name="tfCorrect" defaultValue="true" className={inputCls}>
            <option value="true">Đúng</option>
            <option value="false">Sai</option>
          </select>
        </label>
      ) : type !== "essay" ? (
        <label className={labelCls}>
          {type === "fill_blank" ? "Đáp án chấp nhận" : type === "matching" ? "Các cặp ghép" : "Phương án"}
          <textarea name="options" required rows={5} className={`${inputCls} py-2 font-mono`} />
          <span className="text-xs font-normal text-plum-soft">{TYPE_HINT[type]}</span>
        </label>
      ) : (
        <p className="text-xs text-plum-soft">{TYPE_HINT.essay}</p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className={labelCls}>
          Mức độ
          <select name="level" defaultValue="thong_hieu" className={inputCls}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          Độ khó (1–5)
          <input name="difficulty" type="number" min={1} max={5} defaultValue={2} className={inputCls} />
        </label>
        <label className={labelCls}>
          Điểm
          <input name="points" type="number" min={0.25} max={100} step={0.25} defaultValue={1} className={inputCls} />
        </label>
        <label className={labelCls}>
          Nguồn
          <input name="source" maxLength={300} className={inputCls} />
        </label>
      </div>
      <label className={labelCls}>
        Giải thích đáp án (hiện cho học viên sau khi được phép xem)
        <textarea name="explanation" rows={2} maxLength={4000} className={`${inputCls} py-2`} />
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang lưu…" : "Thêm câu hỏi"}
      </Button>
    </form>
  );
}

export function EditQuestionForm({
  bankId, questionId, type, initial,
}: {
  bankId: string; questionId: string; type: QuestionType;
  initial: { content: string; options: string; level: Level; difficulty: number; points: number; source: string; explanation: string };
}) {
  const [state, action, pending] = useActionState(updateQuestionAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="bankId" value={bankId} />
      <input type="hidden" name="questionId" value={questionId} />
      <input type="hidden" name="type" value={type} />
      <p className="text-xs font-bold text-plum-soft">Loại câu hỏi: {TYPE_LABEL[type]} (không đổi được; muốn đổi loại hãy tạo câu mới)</p>
      <label className={labelCls}>
        Nội dung câu hỏi
        <textarea name="content" required rows={3} maxLength={5000} defaultValue={initial.content} className={`${inputCls} py-2`} />
      </label>
      {type === "true_false" ? (
        <label className={labelCls}>
          Đáp án đúng
          <select name="tfCorrect" defaultValue={initial.options === "Sai" ? "false" : "true"} className={inputCls}>
            <option value="true">Đúng</option>
            <option value="false">Sai</option>
          </select>
        </label>
      ) : type !== "essay" ? (
        <label className={labelCls}>
          {type === "fill_blank" ? "Đáp án chấp nhận" : type === "matching" ? "Các cặp ghép" : "Phương án"}
          <textarea name="options" required rows={5} defaultValue={initial.options} className={`${inputCls} py-2 font-mono`} />
          <span className="text-xs font-normal text-plum-soft">{TYPE_HINT[type]}</span>
        </label>
      ) : (
        <p className="text-xs text-plum-soft">{TYPE_HINT.essay}</p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className={labelCls}>
          Mức độ
          <select name="level" defaultValue={initial.level} className={inputCls}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          Độ khó (1–5)
          <input name="difficulty" type="number" min={1} max={5} defaultValue={initial.difficulty} className={inputCls} />
        </label>
        <label className={labelCls}>
          Điểm
          <input name="points" type="number" min={0.25} max={100} step={0.25} defaultValue={initial.points} className={inputCls} />
        </label>
        <label className={labelCls}>
          Nguồn
          <input name="source" maxLength={300} defaultValue={initial.source} className={inputCls} />
        </label>
      </div>
      <label className={labelCls}>
        Giải thích đáp án
        <textarea name="explanation" rows={2} maxLength={4000} defaultValue={initial.explanation} className={`${inputCls} py-2`} />
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang lưu…" : "Lưu thay đổi"}
      </Button>
    </form>
  );
}

export function ImportQuestionsForm({ bankId }: { bankId: string }) {
  const [state, action, pending] = useActionState(importQuestionsAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="bankId" value={bankId} />
      <label className={labelCls}>
        File CSV (lưu từ Excel: Save as → CSV UTF-8)
        <input name="file" type="file" accept=".csv,text/csv" required className={`${inputCls} py-2`} />
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang nhập…" : "Nhập câu hỏi"}
      </Button>
    </form>
  );
}

export function CreateExamForm() {
  const [state, action, pending] = useActionState(createExamAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={labelCls}>
        Tên đề thi
        <input name="title" required maxLength={160} className={inputCls} />
      </label>
      <label className={labelCls}>
        Mô tả / hướng dẫn làm bài
        <textarea name="description" rows={2} maxLength={4000} className={`${inputCls} py-2`} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>
          Thời gian (phút)
          <input name="duration" type="number" min={1} max={600} defaultValue={45} required className={inputCls} />
        </label>
        <label className={labelCls}>
          Số lượt làm tối đa
          <input name="maxAttempts" type="number" min={1} max={20} defaultValue={1} required className={inputCls} />
        </label>
      </div>
      <label className={labelCls}>
        Khi nào học viên được xem đáp án đúng?
        <select name="reveal" defaultValue="after_submit" className={inputCls}>
          <option value="after_submit">Ngay sau khi nộp bài</option>
          <option value="after_close">Sau khi đề thi đóng</option>
          <option value="never">Không bao giờ (chỉ xem điểm)</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" name="shuffleQuestions" defaultChecked className="size-5 accent-[var(--ev-accent)]" />
        Xáo trộn thứ tự câu hỏi
      </label>
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" name="shuffleOptions" defaultChecked className="size-5 accent-[var(--ev-accent)]" />
        Xáo trộn thứ tự phương án
      </label>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Đang tạo…" : "Tạo đề thi (bản nháp)"}
      </Button>
    </form>
  );
}

export function ExamStatusForm({ examId, status, questionCount }: { examId: string; status: string; questionCount: number }) {
  const [state, action, pending] = useActionState(setExamStatusAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="examId" value={examId} />
      <div className="flex flex-wrap gap-2">
        {status === "draft" && (
          <Button name="status" value="published" disabled={pending || questionCount === 0} type="submit">
            Xuất bản đề thi
          </Button>
        )}
        {status === "published" && (
          <>
            <Button name="status" value="closed" variant="secondary" disabled={pending} type="submit">
              Đóng đề thi
            </Button>
            <Button name="status" value="draft" variant="ghost" disabled={pending} type="submit">
              Về bản nháp
            </Button>
          </>
        )}
        {status === "closed" && (
          <Button name="status" value="published" variant="secondary" disabled={pending} type="submit">
            Mở lại đề thi
          </Button>
        )}
      </div>
      {status === "draft" && questionCount === 0 && <p className="text-xs text-plum-soft">Cần ít nhất một câu hỏi trước khi xuất bản.</p>}
      <Feedback state={state} />
    </form>
  );
}

export function RandomQuestionsForm({ examId, banks }: { examId: string; banks: { id: string; title: string }[] }) {
  const [state, action, pending] = useActionState(addRandomQuestionsAction, undefined);
  if (banks.length === 0) return <p className="text-sm text-plum-soft">Bạn chưa có ngân hàng câu hỏi nào.</p>;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="examId" value={examId} />
      <label className={labelCls}>
        Ngân hàng câu hỏi
        <select name="bankId" className={inputCls}>
          {banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={labelCls}>
          Mức độ
          <select name="level" defaultValue="" className={inputCls}>
            <option value="">Tất cả</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          Số câu
          <input name="count" type="number" min={1} max={200} defaultValue={5} className={inputCls} />
        </label>
      </div>
      <Feedback state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Đang thêm…" : "Thêm câu ngẫu nhiên"}
      </Button>
    </form>
  );
}

export function GradeEssayForm(props: {
  examId: string;
  attemptId: string;
  questionId: string;
  maxPoints: number;
  awarded: number | null;
  comment: string | null;
}) {
  const [state, action, pending] = useActionState(gradeEssayAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="examId" value={props.examId} />
      <input type="hidden" name="attemptId" value={props.attemptId} />
      <input type="hidden" name="questionId" value={props.questionId} />
      <div className="flex flex-wrap items-end gap-3">
        <label className={labelCls}>
          Điểm (tối đa {props.maxPoints})
          <input
            name="points"
            type="number"
            min={0}
            max={props.maxPoints}
            step={0.25}
            required
            defaultValue={props.awarded ?? undefined}
            className={`${inputCls} w-28`}
          />
        </label>
        <label className={`${labelCls} min-w-48 flex-1`}>
          Nhận xét
          <input name="comment" maxLength={2000} defaultValue={props.comment ?? ""} className={inputCls} />
        </label>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu điểm"}
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
