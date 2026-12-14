/**
 * Quy tắc tệp đính kèm cho bài nộp và góp ý. Chặt hơn thư viện tài liệu: không nhận video/âm thanh.
 * MIME do trình duyệt khai báo nên chỉ là lớp kiểm tra đầu vào; tệp luôn được tải xuống dạng "attachment"
 * (không bao giờ hiển thị nội tuyến), nên nội dung độc hại không chạy được trong trang EDUVERSE.
 */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
/** Tổng dung lượng một lần gửi; phải nhỏ hơn bodySizeLimit (26 MB) của Server Actions. */
export const MAX_TOTAL_ATTACHMENT_BYTES = 20 * 1024 * 1024;
export const MAX_SUBMISSION_FILES = 5;
export const MAX_FEEDBACK_FILES = 3;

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
};

export const ATTACHMENT_ACCEPT = Object.keys(ALLOWED).map((e) => "." + e).join(",");

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i + 1).toLowerCase();
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${Math.round((n / 1024 / 1024) * 10) / 10} MB`;
}

/** Tên an toàn làm khóa Storage: chỉ ASCII (bỏ dấu tiếng Việt), không có dấu gạch chéo. Tên gốc vẫn lưu riêng trong DB. */
export function safeAttachmentName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const ascii = base
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[._]+/, "");
  const trimmed = ascii.slice(-100);
  return trimmed || "tep";
}

/** Đường dẫn Storage: {user}/{loại}/{id tham chiếu}/{uuid}-{tên}. Phải khớp tiền tố mà hàm SQL add_*_file kiểm tra. */
export function attachmentPath(userId: string, kind: "submission" | "feedback", refId: string, name: string, uniqueId: string): string {
  return `${userId}/${kind}/${refId}/${uniqueId}-${safeAttachmentName(name)}`;
}

export type AttachmentCheck = { ok: true } | { ok: false; error: string };

/** Kiểm tra cả lô tệp trước khi tải để không tải dở dang. `existing` là số tệp đã có sẵn. */
export function checkAttachments(files: { name: string; size: number; type: string }[], maxCount: number, existing = 0): AttachmentCheck {
  if (existing + files.length > maxCount) return { ok: false, error: `Tối đa ${maxCount} tệp đính kèm (hiện đã có ${existing}).` };
  let total = 0;
  for (const f of files) {
    if (f.size <= 0) return { ok: false, error: `"${f.name}" là tệp rỗng.` };
    if (f.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: `"${f.name}" vượt quá ${formatBytes(MAX_ATTACHMENT_BYTES)}.` };
    const ext = extensionOf(f.name);
    const mimes = ALLOWED[ext];
    if (!mimes) return { ok: false, error: `Định dạng .${ext || "?"} của "${f.name}" không được hỗ trợ (chỉ nhận PDF, Word, PowerPoint, Excel, CSV, TXT, ảnh JPG/PNG/WEBP).` };
    // Một số trình duyệt để trống MIME; khi đó dựa vào phần mở rộng.
    if (f.type && !mimes.includes(f.type)) return { ok: false, error: `Loại tệp của "${f.name}" không khớp với phần mở rộng .${ext}.` };
    total += f.size;
  }
  if (total > MAX_TOTAL_ATTACHMENT_BYTES) return { ok: false, error: `Tổng dung lượng tối đa ${formatBytes(MAX_TOTAL_ATTACHMENT_BYTES)} mỗi lần gửi.` };
  return { ok: true };
}
