import { test } from "node:test";
import assert from "node:assert/strict";
import { ATTACHMENT_ACCEPT, MAX_ATTACHMENT_BYTES, attachmentPath, checkAttachments, formatBytes, safeAttachmentName } from "./validation.ts";

const pdf = (size = 1000, name = "bai.pdf") => ({ name, size, type: "application/pdf" });

test("chấp nhận tệp hợp lệ, kể cả MIME trống", () => {
  assert.equal(checkAttachments([pdf()], 5).ok, true);
  assert.equal(checkAttachments([{ name: "a.docx", size: 10, type: "" }], 5).ok, true);
});

test("từ chối định dạng không hỗ trợ (video, exe, svg, html)", () => {
  for (const name of ["a.mp4", "a.exe", "a.svg", "a.html", "khongphanmorong"]) {
    assert.equal(checkAttachments([{ name, size: 10, type: "application/octet-stream" }], 5).ok, false, name);
  }
});

test("từ chối MIME không khớp phần mở rộng, tệp rỗng và quá lớn", () => {
  assert.equal(checkAttachments([{ name: "a.pdf", size: 10, type: "image/png" }], 5).ok, false);
  assert.equal(checkAttachments([pdf(0)], 5).ok, false);
  assert.equal(checkAttachments([pdf(MAX_ATTACHMENT_BYTES + 1)], 5).ok, false);
  assert.equal(checkAttachments([pdf(MAX_ATTACHMENT_BYTES)], 5).ok, true);
});

test("giới hạn số tệp (tính cả tệp đã có) và tổng dung lượng", () => {
  assert.equal(checkAttachments([pdf(), pdf(), pdf()], 3).ok, true);
  assert.equal(checkAttachments([pdf(), pdf(), pdf(), pdf()], 3).ok, false);
  assert.equal(checkAttachments([pdf(), pdf()], 3, 2).ok, false);
  const big = pdf(MAX_ATTACHMENT_BYTES);
  assert.equal(checkAttachments([big, big], 5).ok, true); // đúng 20 MB
  assert.equal(checkAttachments([big, big, pdf(1)], 5).ok, false); // vượt 20 MB
});

test("tên an toàn: bỏ dấu tiếng Việt, chặn đường dẫn, không để trống", () => {
  assert.equal(safeAttachmentName("Bài tập số 1 – Đại số.pdf"), "Bai_tap_so_1_Dai_so.pdf");
  assert.equal(safeAttachmentName("../../etc/passwd"), "passwd");
  assert.equal(safeAttachmentName("C:\\x\\y\\file.docx"), "file.docx");
  assert.equal(safeAttachmentName("....."), "tep");
  assert.equal(safeAttachmentName("ấ".repeat(300) + ".pdf").length <= 100, true);
});

test("đường dẫn Storage có đúng tiền tố mà hàm SQL kiểm tra", () => {
  const p = attachmentPath("u1", "submission", "s1", "Bài 1.pdf", "uuid-x");
  assert.equal(p, "u1/submission/s1/uuid-x-Bai_1.pdf");
  assert.equal(p.startsWith("u1/submission/s1/"), true);
});

test("định dạng dung lượng và danh sách accept", () => {
  assert.equal(formatBytes(500), "500 B");
  assert.equal(formatBytes(2048), "2 KB");
  assert.equal(formatBytes(5 * 1024 * 1024), "5 MB");
  assert.equal(ATTACHMENT_ACCEPT.includes(".mp4"), false);
  assert.equal(ATTACHMENT_ACCEPT.includes(".pdf"), true);
});
