import { test } from "node:test";
import assert from "node:assert/strict";
import { checkUploadFile, safeFileName, sanitizeSearch, parseKeywords, MAX_UPLOAD_BYTES, cleanExtractedText, isExtractableText, MAX_EXTRACT_CHARS, uploadLimitBytes } from "./validation.ts";

test("chấp nhận tệp hợp lệ", () => {
  const r = checkUploadFile({ name: "Bai giang.PDF", size: 1000, type: "application/pdf" });
  assert.equal(r.ok, true);
});

test("từ chối định dạng lạ, rỗng, quá lớn, sai MIME", () => {
  assert.equal(checkUploadFile({ name: "a.exe", size: 10, type: "application/octet-stream" }).ok, false);
  assert.equal(checkUploadFile({ name: "a.pdf", size: 0, type: "application/pdf" }).ok, false);
  assert.equal(checkUploadFile({ name: "a.pdf", size: MAX_UPLOAD_BYTES + 1, type: "application/pdf" }).ok, false);
  assert.equal(checkUploadFile({ name: "a.pdf", size: 10, type: "text/html" }).ok, false);
  assert.equal(checkUploadFile({ name: "noext", size: 10, type: "application/pdf" }).ok, false);
});

test("tên tệp an toàn, bỏ dấu tiếng Việt và ký tự đường dẫn", () => {
  assert.equal(safeFileName("Đề thi Toán – Học kỳ 1.pdf"), "De-thi-Toan-Hoc-ky-1.pdf");
  assert.equal(safeFileName("../../etc/passwd.txt"), "etc-passwd.txt");
  assert.equal(safeFileName("???.png"), "tai-lieu.png");
});

test("làm sạch chuỗi tìm kiếm", () => {
  assert.equal(sanitizeSearch("toán),id.eq.1"), "toán id.eq.1");
  assert.equal(sanitizeSearch("  a%b  "), "a b");
});

test("tách từ khóa, bỏ trùng và giới hạn", () => {
  assert.deepEqual(parseKeywords("Toán, toán; Lý\n hóa ,"), ["toán", "lý", "hóa"]);
});

test("trích xuất văn bản: chỉ TXT/CSV nhỏ, bỏ NUL/BOM, cắt về giới hạn chỉ mục", () => {
  assert.equal(isExtractableText({ name: "a.TXT", size: 10 }), true);
  assert.equal(isExtractableText({ name: "a.csv", size: 1_000_000 }), true);
  assert.equal(isExtractableText({ name: "a.csv", size: 1_000_001 }), false);
  assert.equal(isExtractableText({ name: "a.pdf", size: 10 }), false);
  assert.equal(cleanExtractedText("\uFEFFxin\u0000 chào"), "xin chào");
  assert.equal(cleanExtractedText("a".repeat(MAX_EXTRACT_CHARS + 500)).length, MAX_EXTRACT_CHARS);
});

test("giới hạn tải lên theo cài đặt: chỉ hạ thấp được, trần 25 MB", () => {
  assert.equal(uploadLimitBytes(10), 10 * 1024 * 1024);
  assert.equal(uploadLimitBytes(500), MAX_UPLOAD_BYTES);
  assert.equal(uploadLimitBytes(0), 1024 * 1024);
  assert.equal(uploadLimitBytes("abc"), MAX_UPLOAD_BYTES);
  assert.equal(uploadLimitBytes(undefined), MAX_UPLOAD_BYTES);
  const f = { name: "a.pdf", size: 6 * 1024 * 1024, type: "application/pdf" };
  assert.equal(checkUploadFile(f, uploadLimitBytes(5)).ok, false);
  assert.equal(checkUploadFile(f, uploadLimitBytes(10)).ok, true);
});
