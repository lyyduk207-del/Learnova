"use client";

import { useMemo, useState, useTransition } from "react";
import { CalendarCheck, RotateCcw, Shuffle, Trash2 } from "lucide-react";

type Card = { id: string; front: string; back: string; subject: string; due_at?: string };
const GRADES = [
  { grade: 0, label: "Quên", cls: "bg-white text-danger" },
  { grade: 1, label: "Khó", cls: "bg-white" },
  { grade: 2, label: "Nhớ", cls: "bg-accent text-white" },
  { grade: 3, label: "Dễ", cls: "bg-white" },
] as const;

/** Bộ thẻ: lọc theo chủ đề, tìm theo nội dung, xáo trộn, lật thẻ và xóa đúng thẻ đang xem. */
export function FlashcardDeck({ cards, deleteAction, reviewAction }: { cards: Card[]; deleteAction: (formData: FormData) => void | Promise<void>; reviewAction: (formData: FormData) => void | Promise<void> }) {
  const [subject, setSubject] = useState("");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [pending, startTransition] = useTransition();
  // Mốc thời gian chốt một lần khi mở chế độ ôn, để danh sách không nhảy khi đồng hồ chạy.
  const [reviewAt, setReviewAt] = useState(0);

  const subjects = useMemo(() => [...new Set(cards.map((c) => c.subject))].sort((a, b) => a.localeCompare(b, "vi")), [cards]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = cards.filter((c) => (!subject || c.subject === subject) && (!q || c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q))
      && (!reviewMode || !c.due_at || new Date(c.due_at).getTime() <= reviewAt));
    if (!order) return base;
    const rank = new Map(order.map((id, i) => [id, i]));
    return [...base].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  }, [cards, subject, query, order, reviewMode, reviewAt]);

  if (!cards.length) return <p className="text-sm text-plum-soft">Chưa có thẻ ghi nhớ. Tạo thẻ đầu tiên ở bên dưới.</p>;

  const safeIndex = Math.min(index, Math.max(filtered.length - 1, 0));
  const card = filtered[safeIndex];
  const reset = () => { setIndex(0); setFlipped(false); };
  const shuffle = () => {
    const ids = cards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    setOrder(ids); reset();
  };
  const field = "min-h-10 rounded-xl border-2 border-blush bg-white px-3 text-sm";
  const toggleReview = () => { setReviewAt(new Date().getTime()); setReviewMode((v) => !v); reset(); };
  const dueCount = cards.filter((c) => !c.due_at || new Date(c.due_at).getTime() <= (reviewAt || new Date().getTime())).length;
  const grade = (id: string, g: number) => {
    const fd = new FormData(); fd.set("id", id); fd.set("grade", String(g));
    setFlipped(false);
    startTransition(async () => { await reviewAction(fd); });
  };

  return (
    <div className="rounded-2xl border-2 border-blush bg-cream p-4">
      <button type="button" onClick={toggleReview} aria-pressed={reviewMode} className={`mb-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold ${reviewMode ? "bg-accent text-white" : "bg-white"}`}>
        <CalendarCheck className="size-4" aria-hidden /> {reviewMode ? "Đang ôn tập theo lịch – bấm để xem tất cả thẻ" : `Ôn tập hôm nay (${dueCount} thẻ đến hạn)`}
      </button>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <select aria-label="Lọc theo chủ đề" value={subject} onChange={(e) => { setSubject(e.target.value); reset(); }} className={field}>
          <option value="">Tất cả chủ đề</option>
          {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input aria-label="Tìm trong thẻ" value={query} onChange={(e) => { setQuery(e.target.value); reset(); }} placeholder="Tìm trong thẻ…" maxLength={80} className={field} />
      </div>
      {!card ? (
        <p className="py-6 text-center text-sm text-plum-soft">{reviewMode ? "Hôm nay bạn đã ôn xong mọi thẻ đến hạn. Quay lại sau nhé!" : "Không có thẻ nào khớp bộ lọc."}</p>
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between text-xs text-plum-soft"><span>{card.subject}</span><span>{safeIndex + 1}/{filtered.length}</span></div>
          <button type="button" onClick={() => setFlipped((v) => !v)} className="flex min-h-36 w-full flex-col items-center justify-center rounded-xl bg-white p-5 text-center shadow-sm focus-visible:outline-2 focus-visible:outline-accent" aria-label="Lật thẻ ghi nhớ">
            <span className="mb-2 text-[10px] font-extrabold uppercase tracking-widest text-accent">{flipped ? "Mặt sau · đáp án" : "Mặt trước · câu hỏi"}</span>
            <span className="whitespace-pre-wrap break-words text-base font-bold">{flipped ? card.back : card.front}</span>
            <span className="mt-4 inline-flex items-center gap-1 text-xs text-plum-soft"><RotateCcw className="size-3" aria-hidden /> Chạm để lật thẻ</span>
          </button>
          {reviewMode && (
            <div className="mt-3" role="group" aria-label="Bạn nhớ thẻ này đến đâu?">
              {flipped ? (
                <div className="grid grid-cols-4 gap-2">
                  {GRADES.map((g) => (
                    <button key={g.grade} type="button" disabled={pending} onClick={() => grade(card.id, g.grade)} className={`min-h-11 rounded-xl px-2 py-2 text-sm font-bold disabled:opacity-50 ${g.cls}`}>{g.label}</button>
                  ))}
                </div>
              ) : (
                <p className="text-center text-xs text-plum-soft">Lật thẻ để xem đáp án, rồi chọn mức bạn nhớ.</p>
              )}
            </div>
          )}
          <div className="mt-3 flex items-center justify-between gap-2">
            <button type="button" className="min-h-11 rounded-xl bg-white px-4 py-2 text-sm font-bold disabled:opacity-40" disabled={safeIndex === 0} onClick={() => { setIndex(safeIndex - 1); setFlipped(false); }}>Trước</button>
            <button type="button" className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-white px-3 py-2 text-sm font-bold" onClick={shuffle} aria-label="Xáo trộn thẻ"><Shuffle className="size-4" aria-hidden /></button>
            <form action={deleteAction} onSubmit={(e) => { if (!window.confirm("Xóa thẻ này?")) e.preventDefault(); }}>
              <input type="hidden" name="id" value={card.id} />
              <button type="submit" className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-white px-3 py-2 text-sm font-bold text-danger" aria-label="Xóa thẻ đang xem"><Trash2 className="size-4" aria-hidden /></button>
            </form>
            <button type="button" className="min-h-11 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white disabled:opacity-40" disabled={safeIndex >= filtered.length - 1} onClick={() => { setIndex(safeIndex + 1); setFlipped(false); }}>Tiếp</button>
          </div>
        </>
      )}
    </div>
  );
}
