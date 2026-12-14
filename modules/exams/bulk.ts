import { LEVELS, LEVEL_LABEL, QUESTION_TYPES, TYPE_LABEL, parseOptions, type Level, type OptionInput, type QuestionType } from "./questions.ts";

/** Nhập/xuất ngân hàng câu hỏi bằng CSV (UTF-8, Excel mở được). Không phụ thuộc thư viện ngoài. */

export const CSV_HEADER = ["loai", "noi_dung", "muc_do", "do_kho", "diem", "phuong_an", "giai_thich", "nguon"] as const;
export const MAX_IMPORT_ROWS = 200;
export const MAX_IMPORT_BYTES = 1_000_000;

/** Đọc CSV theo RFC 4180 (ô có ngoặc kép, xuống dòng trong ô). Tự nhận dấu phân cách , hoặc ; (Excel tiếng Việt hay dùng ;). */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

/** Ô bắt đầu bằng = + - @ có thể bị Excel chạy như công thức; thêm dấu ' phía trước khi xuất. */
function guard(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}
function unguard(v: string): string {
  return /^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v;
}

export function buildCsv(rows: string[][]): string {
  const esc = (v: string) => (/[",\r\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return "\uFEFF" + rows.map((r) => r.map((v) => esc(guard(v))).join(",")).join("\r\n") + "\r\n";
}

export type ExportQuestion = {
  type: QuestionType; content: string; cognitive_level: Level; difficulty: number; points: number;
  explanation: string | null; source: string | null; options: { text: string; match_text: string | null; is_correct: boolean; position: number }[];
};

/** Văn bản phương án đúng cú pháp ô nhập trên giao diện (dùng cho xuất CSV và form sửa). */
export function optionsToText(type: QuestionType, options: ExportQuestion["options"]): string {
  const opts = [...options].sort((a, b) => a.position - b.position);
  if (type === "essay") return "";
  if (type === "true_false") return opts.find((o) => o.is_correct)?.text === "Sai" ? "Sai" : "Đúng";
  if (type === "matching") return opts.map((o) => `${o.text} => ${o.match_text ?? ""}`).join("\n");
  if (type === "fill_blank") return opts.map((o) => o.text).join("\n");
  return opts.map((o) => (o.is_correct ? "*" : "") + o.text).join("\n");
}

export function questionsToCsv(qs: ExportQuestion[]): string {
  const rows = [[...CSV_HEADER] as string[]];
  for (const q of qs) {
    rows.push([q.type, q.content, q.cognitive_level, String(q.difficulty), String(q.points), optionsToText(q.type, q.options), q.explanation ?? "", q.source ?? ""]);
  }
  return buildCsv(rows);
}

export function templateCsv(): string {
  return buildCsv([
    [...CSV_HEADER],
    ["single", "Thủ đô của Việt Nam là gì?", "nhan_biet", "1", "1", "*Hà Nội\nHuế\nĐà Nẵng", "Hà Nội là thủ đô.", ""],
    ["multiple", "Những số nào là số nguyên tố?", "thong_hieu", "2", "1", "*2\n*3\n4\n9", "", ""],
    ["true_false", "Trái Đất quay quanh Mặt Trời.", "nhan_biet", "1", "1", "Đúng", "", ""],
    ["fill_blank", "Thủ đô của Pháp là ____.", "nhan_biet", "1", "1", "Paris", "", ""],
    ["matching", "Ghép quốc gia với thủ đô.", "thong_hieu", "2", "2", "Pháp => Paris\nNhật Bản => Tokyo", "", ""],
    ["essay", "Phân tích ý nghĩa của hình ảnh con đường trong bài thơ.", "van_dung", "3", "3", "", "", "Ngữ văn 12"],
  ]);
}

export type ImportRow = {
  type: QuestionType; content: string; level: Level; difficulty: number; points: number;
  explanation: string; source: string; options: OptionInput[];
};
export type ImportResult = { rows: ImportRow[]; errors: string[] };

const norm = (s: string) => s.trim().toLowerCase().normalize("NFC").replace(/\s+/g, " ");
const TYPE_ALIASES = new Map<string, QuestionType>();
for (const t of QUESTION_TYPES) { TYPE_ALIASES.set(t, t); TYPE_ALIASES.set(norm(TYPE_LABEL[t]), t); }
const LEVEL_ALIASES = new Map<string, Level>();
for (const l of LEVELS) { LEVEL_ALIASES.set(l, l); LEVEL_ALIASES.set(norm(LEVEL_LABEL[l]), l); }

/** Kiểm tra toàn bộ file trước; có lỗi ở bất kỳ dòng nào thì không nhập dòng nào (tránh nhập dở dang). */
export function parseQuestionCsv(text: string): ImportResult {
  const table = parseCsv(text);
  const errors: string[] = [];
  if (table.length < 2) return { rows: [], errors: ["File không có dòng dữ liệu nào (cần dòng tiêu đề và ít nhất một câu hỏi)."] };
  const header = table[0].map((h) => norm(h));
  const idx = (name: string) => header.indexOf(name);
  const missing = CSV_HEADER.filter((h) => h !== "giai_thich" && h !== "nguon" && idx(h) === -1);
  if (missing.length) return { rows: [], errors: [`Thiếu cột: ${missing.join(", ")}. Hãy tải file mẫu để lấy đúng tiêu đề.`] };
  if (table.length - 1 > MAX_IMPORT_ROWS) return { rows: [], errors: [`Mỗi lần nhập tối đa ${MAX_IMPORT_ROWS} câu.`] };

  const rows: ImportRow[] = [];
  const get = (r: string[], name: string) => unguard((r[idx(name)] ?? "").trim());
  for (let n = 1; n < table.length; n++) {
    const r = table[n];
    const line = n + 1;
    const fail = (msg: string) => errors.push(`Dòng ${line}: ${msg}`);
    const type = TYPE_ALIASES.get(norm(get(r, "loai")));
    if (!type) { fail(`loại câu hỏi "${get(r, "loai").slice(0, 30)}" không hợp lệ (dùng: ${QUESTION_TYPES.join(", ")}).`); continue; }
    const content = get(r, "noi_dung");
    if (!content || content.length > 5000) { fail("nội dung trống hoặc dài quá 5000 ký tự."); continue; }
    const level = LEVEL_ALIASES.get(norm(get(r, "muc_do")) || "thong_hieu");
    if (!level) { fail(`mức độ không hợp lệ (dùng: ${LEVELS.join(", ")}).`); continue; }
    const difficulty = Number(get(r, "do_kho") || 2);
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) { fail("độ khó phải là số nguyên 1–5."); continue; }
    const points = Number((get(r, "diem") || "1").replace(",", "."));
    if (!(points > 0 && points <= 100)) { fail("điểm phải lớn hơn 0 và tối đa 100."); continue; }
    const explanation = get(r, "giai_thich");
    const source = get(r, "nguon");
    if (explanation.length > 4000) { fail("giải thích dài quá 4000 ký tự."); continue; }
    if (source.length > 300) { fail("nguồn dài quá 300 ký tự."); continue; }
    const rawOpts = get(r, "phuong_an");
    const tf = type === "true_false" ? String(["dung", "đúng", "true", "1"].includes(norm(rawOpts))) : "true";
    if (type === "true_false" && !["dung", "đúng", "true", "1", "sai", "false", "0"].includes(norm(rawOpts))) { fail('câu Đúng/Sai: cột phuong_an ghi "Đúng" hoặc "Sai".'); continue; }
    const opts = parseOptions(type, rawOpts, tf);
    if (!opts.ok) { fail(opts.error); continue; }
    rows.push({ type, content, level, difficulty, points, explanation, source, options: opts.options });
  }
  return { rows: errors.length ? [] : rows, errors: errors.slice(0, 20) };
}
