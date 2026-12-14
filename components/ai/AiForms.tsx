"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { askTutorAction, draftQuestionsAction, draftLessonPlanAction, analyzeLibraryTextAction, type AiState } from "@/modules/ai/actions";

const inputCls = "min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm focus:border-accent";

function Result({ state }: { state: AiState }) {
  if (!state) return null;
  if (state.error) return <StatusBanner level="danger" title={state.error} />;
  return (
    <div className="flex flex-col gap-2">
      <p className="rounded-full bg-mauve px-3 py-1 text-xs font-bold self-start">Do AI tạo, có thể sai. Hãy kiểm tra lại trước khi dùng.</p>
      <div className="whitespace-pre-wrap rounded-2xl bg-cream p-4 text-sm" aria-live="polite">
        {state.answer}
      </div>
    </div>
  );
}

export function TutorForm() {
  const [state, action, pending] = useActionState(askTutorAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-bold">
        Bạn muốn hỏi gì?
        <textarea name="question" required minLength={3} maxLength={6000} rows={4} className={`${inputCls} py-2`} />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "AI đang trả lời…" : "Hỏi gia sư AI"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function DraftForm() {
  const [state, action, pending] = useActionState(draftQuestionsAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-bold">
        Chủ đề / phạm vi kiến thức
        <textarea name="topic" required minLength={3} maxLength={2000} rows={3} className={`${inputCls} py-2`} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm font-bold">
          Số câu
          <input name="count" type="number" min={1} max={10} defaultValue={5} className={inputCls} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Mức độ
          <select name="level" defaultValue="thong_hieu" className={inputCls}>
            <option value="nhan_biet">Nhận biết</option>
            <option value="thong_hieu">Thông hiểu</option>
            <option value="van_dung">Vận dụng</option>
            <option value="van_dung_cao">Vận dụng cao</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-plum-soft">AI chỉ soạn bản nháp để bạn đọc. Nó không tự lưu vào ngân hàng câu hỏi; bạn tự kiểm tra rồi nhập từng câu.</p>
      <Button type="submit" disabled={pending}>
        {pending ? "AI đang soạn…" : "Soạn bản nháp câu hỏi"}
      </Button>
      <Result state={state} />
    </form>
  );
}


export function LessonPlanForm() {
  const [state, action, pending] = useActionState(draftLessonPlanAction, undefined);
  return <form action={action} className="flex flex-col gap-3">
    <label className="flex flex-col gap-1 text-sm font-bold">Chủ đề bài giảng<textarea name="topic" required minLength={3} maxLength={2000} rows={3} className={`${inputCls} py-2`} /></label>
    <label className="flex flex-col gap-1 text-sm font-bold">Đối tượng học<input name="audience" required maxLength={120} defaultValue="Sinh viên đại học" className={inputCls} /></label>
    <label className="flex flex-col gap-1 text-sm font-bold">Thời lượng (phút)<input name="duration" type="number" min={15} max={360} defaultValue={90} className={inputCls} /></label>
    <Button type="submit" disabled={pending}>{pending ? "Đang thiết kế…" : "Tạo kế hoạch bài giảng"}</Button><Result state={state} />
  </form>;
}

export function DocumentAnalysisForm({ documents }: { documents: { id: string; title: string }[] }) {
  const [state, action, pending] = useActionState(analyzeLibraryTextAction, undefined);
  return <form action={action} className="flex flex-col gap-3">
    <label className="flex flex-col gap-1 text-sm font-bold">Chọn tài liệu TXT/CSV<select name="documentId" required className={inputCls}><option value="">Chọn tài liệu</option>{documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
    <p className="text-xs text-plum-soft">Chỉ tài liệu thuộc thư viện cá nhân và đã trích xuất văn bản được gửi tới nhà cung cấp AI.</p>
    <Button type="submit" disabled={pending || documents.length === 0}>{pending ? "Đang phân tích…" : "Phân tích tài liệu"}</Button><Result state={state} />
  </form>;
}
