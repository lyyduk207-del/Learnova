"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Flag, Maximize, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { saveAnswerAction, submitAttemptAction, logAttemptEventAction } from "@/modules/exams/actions";
import { formatCountdown, isAnswered, type QuestionType } from "@/modules/exams/questions";
import { cn } from "@/lib/utils";

type Opt = { id: string; text: string };
export type PaperQuestion = {
  id: string;
  type: QuestionType;
  content: string;
  points: number;
  options: Opt[];
  lefts: Opt[];
  rights: Opt[];
  answer: Record<string, unknown> | null;
  flagged: boolean;
};

type Props = {
  attemptId: string;
  examId: string;
  title: string;
  description: string | null;
  deadlineAt: string;
  serverNow: string;
  questions: PaperQuestion[];
};

type SaveState = "saved" | "saving" | "error";

export function ExamRoom({ attemptId, examId, title, description, deadlineAt, serverNow, questions }: Props) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, Record<string, unknown> | null>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, q.answer])),
  );
  const [flags, setFlags] = useState<Record<string, boolean>>(() => Object.fromEntries(questions.map((q) => [q.id, q.flagged])));
  const [index, setIndex] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [leaveCount, setLeaveCount] = useState(0);

  // Đồng hồ: lấy giờ máy chủ làm chuẩn, chỉ dùng đồng hồ máy để đếm tiếp.
  const [offset] = useState(() => Date.parse(serverNow) - Date.now());
  const deadlineMs = useMemo(() => Date.parse(deadlineAt), [deadlineAt]);
  const [remaining, setRemaining] = useState(() => deadlineMs - (Date.now() + offset));

  const dirty = useRef(new Map<string, { answer: Record<string, unknown> | null; flagged: boolean }>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const finished = useRef(false);

  const flush = useCallback(async () => {
    if (dirty.current.size === 0) return true;
    setSaveState("saving");
    const entries = [...dirty.current.entries()];
    let ok = true;
    for (const [qid, v] of entries) {
      const r = await saveAnswerAction(attemptId, qid, v.answer, v.flagged);
      if (r.ok) {
        // Chỉ xóa nếu trong lúc lưu người dùng chưa sửa tiếp.
        if (dirty.current.get(qid) === v) dirty.current.delete(qid);
      } else {
        ok = false;
      }
    }
    setSaveState(ok ? "saved" : "error");
    return ok;
  }, [attemptId]);

  const queueSave = useCallback(
    (qid: string, answer: Record<string, unknown> | null, flagged: boolean, delay: number) => {
      dirty.current.set(qid, { answer, flagged });
      setSaveState("saving");
      const t = timers.current.get(qid);
      if (t) clearTimeout(t);
      timers.current.set(
        qid,
        setTimeout(() => void flush(), delay),
      );
    },
    [flush],
  );

  const finish = useCallback(
    async (auto: boolean) => {
      if (finished.current) return;
      finished.current = true;
      setSubmitting(true);
      setSubmitError(null);
      await flush();
      const r = await submitAttemptAction(attemptId);
      if (!r.ok && !auto) {
        finished.current = false;
        setSubmitting(false);
        setSubmitError(r.error);
        return;
      }
      // Hết giờ: máy chủ tự nộp bài khi tải trang kết quả, nên vẫn chuyển trang ngay cả khi lệnh nộp báo lỗi.
      router.replace(`/exams/${examId}/result/${attemptId}`);
    },
    [attemptId, examId, flush, router],
  );

  // Đếm ngược và tự nộp khi hết giờ.
  useEffect(() => {
    const id = setInterval(() => {
      const left = deadlineMs - (Date.now() + offset);
      setRemaining(left);
      if (left <= 0) void finish(true);
    }, 500);
    return () => clearInterval(id);
  }, [deadlineMs, offset, finish]);

  // Thử lại các câu chưa lưu được.
  useEffect(() => {
    const id = setInterval(() => {
      if (dirty.current.size > 0) void flush();
    }, 5000);
    return () => clearInterval(id);
  }, [flush]);

  // Ghi nhận rời tab / thoát toàn màn hình (chỉ để giáo viên tham khảo).
  // Một lần rời trang thường bắn cả "blur" lẫn "visibilitychange", nên tính theo từng LẦN RỜI:
  // chỉ ghi khi chuyển từ "đang ở trang" sang "đã rời", và chỉ tính lại sau khi học viên quay lại.
  useEffect(() => {
    let away = false;
    let wasFullscreen = false;
    const log = (type: "blur" | "hidden" | "fullscreen_exit") => {
      setLeaveCount((n) => n + 1);
      void logAttemptEventAction(attemptId, type);
    };
    const leave = (type: "blur" | "hidden") => {
      if (away || finished.current) return;
      away = true;
      log(type);
    };
    const back = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) away = false;
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave("hidden");
      else back();
    };
    const onBlur = () => leave("blur");
    const onFs = () => {
      if (document.fullscreenElement) wasFullscreen = true;
      else if (wasFullscreen) {
        wasFullscreen = false;
        if (!finished.current) log("fullscreen_exit");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", back);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", back);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [attemptId]);

  // Cảnh báo khi đóng tab với câu trả lời chưa lưu.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current.size > 0 && !finished.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const q = questions[index];
  const setAnswer = (qid: string, answer: Record<string, unknown> | null, delay: number) => {
    setAnswers((a) => ({ ...a, [qid]: answer }));
    queueSave(qid, answer, flags[qid] ?? false, delay);
  };
  const toggleFlag = (qid: string) => {
    const next = !flags[qid];
    setFlags((f) => ({ ...f, [qid]: next }));
    queueSave(qid, answers[qid] ?? null, next, 0);
  };

  const answeredCount = questions.filter((x) => isAnswered(x.type, answers[x.id])).length;
  const lowTime = remaining <= 60_000;

  return (
    <div className="flex flex-col gap-4">
      <header className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b-2 border-blush bg-cream/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border-2">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold">{title}</h1>
          <p className="text-xs text-plum-soft" aria-live="polite">
            {saveState === "saved" && "Đã lưu tự động"}
            {saveState === "saving" && "Đang lưu…"}
            {saveState === "error" && "Chưa lưu được — đang thử lại. Hãy kiểm tra kết nối mạng."}
          </p>
        </div>
        <div
          className={cn("rounded-2xl px-4 py-2 text-xl font-extrabold tabular-nums", lowTime ? "bg-red-50 text-danger" : "bg-mauve text-plum")}
          role="timer"
          aria-label="Thời gian còn lại"
        >
          {formatCountdown(remaining)}
        </div>
      </header>

      {description && <p className="text-sm text-plum-soft">{description}</p>}

      <div className="flex flex-wrap items-center gap-2 text-xs text-plum-soft">
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-xl border-2 border-blush bg-white px-3 py-2 font-bold text-plum"
          onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})}
        >
          <Maximize className="size-4" aria-hidden /> Toàn màn hình
        </button>
        <span>
          Hệ thống chỉ ghi lại số lần bạn rời khỏi trang ({leaveCount} lần trong phiên này) để giáo viên tham khảo. Đây không phải biện pháp chống gian lận tuyệt đối.
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
        <section className="rounded-card border-2 border-blush/70 bg-white p-5 sm:p-6" aria-labelledby="q-title">
          <div className="flex items-start justify-between gap-3">
            <h2 id="q-title" className="text-sm font-bold text-plum-soft">
              Câu {index + 1}/{questions.length} · {q.points} điểm
            </h2>
            <button
              type="button"
              onClick={() => toggleFlag(q.id)}
              aria-pressed={flags[q.id]}
              className={cn(
                "inline-flex min-h-11 items-center gap-1 rounded-xl border-2 px-3 text-xs font-bold",
                flags[q.id] ? "border-warning bg-amber-50 text-warning" : "border-blush bg-white text-plum",
              )}
            >
              <Flag className="size-4" aria-hidden /> {flags[q.id] ? "Đã đánh dấu" : "Đánh dấu xem lại"}
            </button>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-base font-semibold">{q.content}</p>
          <div className="mt-4">
            <QuestionInput q={q} value={answers[q.id] ?? null} onChange={setAnswer} />
          </div>
          <div className="mt-6 flex justify-between gap-2">
            <Button variant="secondary" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
              Câu trước
            </Button>
            <Button variant="secondary" disabled={index === questions.length - 1} onClick={() => setIndex((i) => i + 1)}>
              Câu sau
            </Button>
          </div>
        </section>

        <aside className="flex flex-col gap-3 rounded-card border-2 border-blush/70 bg-white p-4" aria-label="Bảng câu hỏi">
          <p className="text-sm font-bold">
            Đã trả lời {answeredCount}/{questions.length}
          </p>
          <ol className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-5">
            {questions.map((x, i) => {
              const done = isAnswered(x.type, answers[x.id]);
              return (
                <li key={x.id}>
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`Câu ${i + 1}${done ? ", đã trả lời" : ", chưa trả lời"}${flags[x.id] ? ", đã đánh dấu" : ""}`}
                    aria-current={i === index}
                    className={cn(
                      "relative min-h-11 w-full rounded-xl border-2 text-sm font-bold",
                      done ? "border-accent bg-accent/15" : "border-blush bg-white",
                      i === index && "ring-2 ring-plum",
                    )}
                  >
                    {i + 1}
                    {flags[x.id] && <span className="absolute -right-1 -top-1 size-3 rounded-full bg-warning" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ol>
          <Button onClick={() => setConfirming(true)} disabled={submitting}>
            <Send className="size-4" aria-hidden /> Nộp bài
          </Button>
        </aside>
      </div>

      {confirming && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="fixed inset-0 z-20 grid place-items-center bg-plum/40 p-4">
          <div className="w-full max-w-md rounded-card border-2 border-blush bg-white p-6">
            <h2 id="confirm-title" className="text-lg font-extrabold">
              Nộp bài ngay?
            </h2>
            <p className="mt-2 text-sm">
              Bạn đã trả lời {answeredCount}/{questions.length} câu
              {questions.length - answeredCount > 0 ? `, còn ${questions.length - answeredCount} câu chưa trả lời` : ""}.
              {Object.values(flags).some(Boolean) ? " Có câu đang được đánh dấu xem lại." : ""} Sau khi nộp, bạn không thể sửa bài.
            </p>
            {submitError && (
              <div className="mt-3">
                <StatusBanner level="danger" title={submitError} />
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" disabled={submitting} onClick={() => setConfirming(false)}>
                Làm tiếp
              </Button>
              <Button disabled={submitting} onClick={() => void finish(false)}>
                {submitting ? "Đang nộp…" : "Nộp bài"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {remaining <= 0 && (
        <div role="alert" className="fixed inset-0 z-30 grid place-items-center bg-plum/50 p-4">
          <div className="rounded-card bg-white p-6 text-center font-bold">Hết giờ. Đang nộp bài của bạn…</div>
        </div>
      )}
    </div>
  );
}

function QuestionInput({
  q,
  value,
  onChange,
}: {
  q: PaperQuestion;
  value: Record<string, unknown> | null;
  onChange: (qid: string, a: Record<string, unknown> | null, delay: number) => void;
}) {
  const choiceCls = (on: boolean) =>
    cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-2 text-sm", on ? "border-accent bg-accent/10" : "border-blush bg-white");

  if (q.type === "single" || q.type === "true_false") {
    const chosen = typeof value?.option === "string" ? value.option : "";
    return (
      <div role="radiogroup" className="flex flex-col gap-2">
        {q.options.map((o) => (
          <label key={o.id} className={choiceCls(chosen === o.id)}>
            <input
              type="radio"
              name={`q-${q.id}`}
              checked={chosen === o.id}
              onChange={() => onChange(q.id, { option: o.id }, 0)}
              className="size-5 accent-[var(--ev-accent)]"
            />
            {o.text}
          </label>
        ))}
      </div>
    );
  }

  if (q.type === "multiple") {
    const chosen = Array.isArray(value?.options) ? (value.options as string[]) : [];
    return (
      <div className="flex flex-col gap-2">
        {q.options.map((o) => {
          const on = chosen.includes(o.id);
          return (
            <label key={o.id} className={choiceCls(on)}>
              <input
                type="checkbox"
                checked={on}
                onChange={() => {
                  const next = on ? chosen.filter((x) => x !== o.id) : [...chosen, o.id];
                  onChange(q.id, next.length ? { options: next } : null, 0);
                }}
                className="size-5 accent-[var(--ev-accent)]"
              />
              {o.text}
            </label>
          );
        })}
      </div>
    );
  }

  if (q.type === "fill_blank") {
    const text = typeof value?.text === "string" ? value.text : "";
    return (
      <input
        value={text}
        maxLength={500}
        onChange={(e) => onChange(q.id, e.target.value ? { text: e.target.value } : null, 700)}
        aria-label="Câu trả lời"
        className="min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm focus:border-accent"
      />
    );
  }

  if (q.type === "essay") {
    const text = typeof value?.text === "string" ? value.text : "";
    return (
      <textarea
        value={text}
        rows={8}
        maxLength={10000}
        onChange={(e) => onChange(q.id, e.target.value ? { text: e.target.value } : null, 1000)}
        aria-label="Bài làm tự luận"
        className="w-full rounded-2xl border-2 border-blush bg-white p-3 text-sm focus:border-accent"
      />
    );
  }

  // matching
  const pairs = (value?.pairs && typeof value.pairs === "object" ? value.pairs : {}) as Record<string, string>;
  return (
    <div className="flex flex-col gap-3">
      {q.lefts.map((l) => (
        <label key={l.id} className="flex flex-col gap-1 text-sm font-bold sm:flex-row sm:items-center sm:gap-3">
          <span className="sm:w-1/2">{l.text}</span>
          <select
            value={pairs[l.id] ?? ""}
            onChange={(e) => {
              const next = { ...pairs };
              if (e.target.value) next[l.id] = e.target.value;
              else delete next[l.id];
              onChange(q.id, Object.keys(next).length ? { pairs: next } : null, 0);
            }}
            className="min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm sm:w-1/2"
          >
            <option value="">— chọn —</option>
            {q.rights.map((r) => (
              <option key={r.id} value={r.id}>
                {r.text}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
