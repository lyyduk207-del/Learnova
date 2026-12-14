export const QUESTION_TYPES = ["single", "multiple", "true_false", "fill_blank", "essay", "matching"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const TYPE_LABEL: Record<QuestionType, string> = {
  single: "Trắc nghiệm một đáp án",
  multiple: "Trắc nghiệm nhiều đáp án",
  true_false: "Đúng/Sai",
  fill_blank: "Điền khuyết",
  essay: "Tự luận",
  matching: "Ghép đôi",
};

export const LEVELS = ["nhan_biet", "thong_hieu", "van_dung", "van_dung_cao"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = {
  nhan_biet: "Nhận biết",
  thong_hieu: "Thông hiểu",
  van_dung: "Vận dụng",
  van_dung_cao: "Vận dụng cao",
};

export const TYPE_HINT: Record<QuestionType, string> = {
  single: "Mỗi dòng một phương án. Đặt dấu * trước phương án đúng (chỉ một). Ví dụ: *Hà Nội",
  multiple: "Mỗi dòng một phương án. Đặt dấu * trước mỗi phương án đúng (một hoặc nhiều).",
  true_false: "Chọn đáp án đúng bên dưới.",
  fill_blank: "Mỗi dòng là một đáp án được chấp nhận (không phân biệt hoa/thường và khoảng trắng thừa).",
  essay: "Không cần phương án. Giáo viên chấm điểm sau khi học viên nộp bài.",
  matching: "Mỗi dòng một cặp theo dạng: vế trái => vế phải. Ví dụ: Pháp => Paris",
};

export type OptionInput = { text: string; match_text?: string; is_correct?: boolean };
export type OptionsResult = { ok: true; options: OptionInput[] } | { ok: false; error: string };

const MAX_OPTIONS = 20;
const MAX_LEN = 2000;

/** Chuyển nội dung ô nhập phương án thành danh sách có cấu trúc, kiểm tra theo từng loại câu hỏi. */
export function parseOptions(type: QuestionType, raw: string, trueFalseCorrect: string): OptionsResult {
  if (type === "essay") return { ok: true, options: [] };
  if (type === "true_false") {
    const t = trueFalseCorrect === "true";
    return { ok: true, options: [{ text: "Đúng", is_correct: t }, { text: "Sai", is_correct: !t }] };
  }
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length > MAX_OPTIONS) return { ok: false, error: `Tối đa ${MAX_OPTIONS} dòng.` };
  if (lines.some((l) => l.length > MAX_LEN)) return { ok: false, error: `Mỗi dòng tối đa ${MAX_LEN} ký tự.` };

  if (type === "fill_blank") {
    if (lines.length < 1) return { ok: false, error: "Cần ít nhất một đáp án chấp nhận được." };
    return { ok: true, options: lines.map((text) => ({ text, is_correct: true })) };
  }

  if (type === "matching") {
    const pairs: OptionInput[] = [];
    for (const l of lines) {
      const i = l.indexOf("=>");
      const left = i === -1 ? "" : l.slice(0, i).trim();
      const right = i === -1 ? "" : l.slice(i + 2).trim();
      if (!left || !right) return { ok: false, error: `Dòng "${l.slice(0, 40)}" chưa đúng dạng "vế trái => vế phải".` };
      pairs.push({ text: left, match_text: right });
    }
    if (pairs.length < 2) return { ok: false, error: "Câu ghép đôi cần ít nhất 2 cặp." };
    return { ok: true, options: pairs };
  }

  const opts = lines.map((l) => (l.startsWith("*") ? { text: l.slice(1).trim(), is_correct: true } : { text: l, is_correct: false }));
  if (opts.some((o) => !o.text)) return { ok: false, error: "Có phương án để trống sau dấu *." };
  if (opts.length < 2) return { ok: false, error: "Cần ít nhất 2 phương án." };
  const correct = opts.filter((o) => o.is_correct).length;
  if (type === "single" && correct !== 1) return { ok: false, error: "Câu một đáp án cần đúng 1 phương án đúng (đánh dấu *)." };
  if (type === "multiple" && correct < 1) return { ok: false, error: "Hãy đánh dấu * ít nhất một phương án đúng." };
  return { ok: true, options: opts };
}

export function isQuestionType(v: unknown): v is QuestionType {
  return typeof v === "string" && (QUESTION_TYPES as readonly string[]).includes(v);
}
export function isLevel(v: unknown): v is Level {
  return typeof v === "string" && (LEVELS as readonly string[]).includes(v);
}

/** Dạng câu trả lời lưu trong database, khớp với hàm chấm điểm ở 0004_exams.sql. */
export type AnswerValue =
  | { option: string }
  | { options: string[] }
  | { text: string }
  | { pairs: Record<string, string> };

/** Câu đã có trả lời thực sự (dùng để tô màu bảng điều hướng câu hỏi). */
export function isAnswered(type: QuestionType, a: unknown): boolean {
  if (!a || typeof a !== "object") return false;
  const v = a as Record<string, unknown>;
  if (type === "single" || type === "true_false") return typeof v.option === "string" && v.option !== "";
  if (type === "multiple") return Array.isArray(v.options) && v.options.length > 0;
  if (type === "fill_blank" || type === "essay") return typeof v.text === "string" && v.text.trim() !== "";
  if (type === "matching") return !!v.pairs && typeof v.pairs === "object" && Object.keys(v.pairs as object).length > 0;
  return false;
}

export function formatScore(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return Number(n).toLocaleString("vi-VN", { maximumFractionDigits: 2 });
}

export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}
