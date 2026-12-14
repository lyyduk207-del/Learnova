/**
 * Quy tắc tải lên: danh sách cho phép (allowlist) theo cả phần mở rộng lẫn MIME type.
 * Lưu ý: MIME do trình duyệt khai báo, không phải bằng chứng nội dung thật; đây chỉ là lớp kiểm tra đầu vào.
 * Việc quét mã độc/kiểm tra nội dung sâu hơn thuộc Đợt 4.
 */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const ALLOWED: Record<string, string[]> = {
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ppt: ["application/vnd.ms-powerpoint"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  xls: ["application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  csv: ["text/csv", "application/csv", "application/vnd.ms-excel"],
  txt: ["text/plain"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  webp: ["image/webp"],
  gif: ["image/gif"],
  mp4: ["video/mp4"],
  webm: ["video/webm"],
  mp3: ["audio/mpeg"],
  wav: ["audio/wav", "audio/x-wav"],
  ogg: ["audio/ogg"],
};

export const ACCEPT_ATTR = Object.keys(ALLOWED)
  .map((e) => "." + e)
  .join(",");

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i + 1).toLowerCase();
}

export type FileCheck = { ok: true; ext: string } | { ok: false; error: string };

export function checkUploadFile(file: { name: string; size: number; type: string }, maxBytes: number = MAX_UPLOAD_BYTES): FileCheck {
  if (file.size === 0) return { ok: false, error: `"${file.name}" là tệp rỗng.` };
  const limit = Math.min(maxBytes, MAX_UPLOAD_BYTES); // 25 MB là trần cứng của bucket Storage
  if (file.size > limit)
    return { ok: false, error: `"${file.name}" vượt quá ${Math.round((limit / 1024 / 1024) * 10) / 10} MB.` };
  const ext = extensionOf(file.name);
  const mimes = ALLOWED[ext];
  if (!mimes) return { ok: false, error: `Định dạng .${ext || "?"} chưa được hỗ trợ ("${file.name}").` };
  if (!mimes.includes(file.type)) return { ok: false, error: `Loại tệp của "${file.name}" không khớp với phần mở rộng .${ext}.` };
  return { ok: true, ext };
}

/** Tên tệp an toàn cho đường dẫn Storage: bỏ dấu, chỉ giữ chữ-số-._- ; giới hạn độ dài. */
export function safeFileName(name: string): string {
  const ext = extensionOf(name);
  const base = (ext ? name.slice(0, -(ext.length + 1)) : name)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
  return `${base || "tai-lieu"}${ext ? "." + ext : ""}`;
}

/** Làm sạch chuỗi tìm kiếm để không phá cú pháp bộ lọc PostgREST (or/ilike). */
export function sanitizeSearch(q: string): string {
  return q.replace(/[,()%*\\_:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

export function parseKeywords(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(/[,;\n]/)) {
    const k = part.trim().toLowerCase().slice(0, 40);
    if (k) seen.add(k);
    if (seen.size >= 20) break;
  }
  return [...seen];
}

/** Giới hạn văn bản trích xuất; khớp ràng buộc documents_extracted_text_len (200000) trong migration 0009. */
export const MAX_EXTRACT_CHARS = 200_000;
export const MAX_EXTRACT_FILE_BYTES = 1_000_000;

/** Chỉ TXT/CSV được trích xuất trực tiếp; các định dạng khác cần worker riêng (chưa có). */
export function isExtractableText(file: { name: string; size: number }): boolean {
  const ext = extensionOf(file.name);
  return (ext === "txt" || ext === "csv") && file.size <= MAX_EXTRACT_FILE_BYTES;
}

/** Postgres không lưu được ký tự NUL trong text; cắt về giới hạn chỉ mục để không vượt giới hạn tsvector. */
export function cleanExtractedText(raw: string): string {
  return raw.replace(/\u0000/g, "").replace(/^\uFEFF/, "").slice(0, MAX_EXTRACT_CHARS);
}

/** Đổi số MB trong cài đặt hệ thống sang byte, luôn nằm trong [1 MB, 25 MB]; giá trị lạ → 25 MB. */
export function uploadLimitBytes(settingMb: unknown): number {
  const mb = typeof settingMb === "number" && Number.isFinite(settingMb) ? Math.floor(settingMb) : MAX_UPLOAD_BYTES / 1024 / 1024;
  return Math.min(Math.max(mb, 1), MAX_UPLOAD_BYTES / 1024 / 1024) * 1024 * 1024;
}
