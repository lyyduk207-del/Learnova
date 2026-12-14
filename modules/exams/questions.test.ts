import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOptions, isAnswered, formatCountdown, formatScore } from "./questions.ts";

test("một đáp án: cần đúng 1 dấu *", () => {
  const r = parseOptions("single", "1\n*2\n3", "");
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.options.map((o) => o.is_correct), [false, true, false]);
  assert.equal(parseOptions("single", "*1\n*2", "").ok, false);
  assert.equal(parseOptions("single", "1\n2", "").ok, false);
  assert.equal(parseOptions("single", "*chỉ một", "").ok, false);
  assert.equal(parseOptions("single", "a\n*", "").ok, false);
});

test("nhiều đáp án: ít nhất 1 đúng", () => {
  assert.equal(parseOptions("multiple", "*a\n*b\nc", "").ok, true);
  assert.equal(parseOptions("multiple", "a\nb", "").ok, false);
});

test("đúng/sai tạo hai lựa chọn cố định", () => {
  const r = parseOptions("true_false", "bỏ qua", "false");
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.options, [{ text: "Đúng", is_correct: false }, { text: "Sai", is_correct: true }]);
});

test("điền khuyết, ghép đôi, tự luận", () => {
  assert.equal(parseOptions("fill_blank", "", "").ok, false);
  const f = parseOptions("fill_blank", "Hà Nội\nHa Noi", "");
  assert.equal(f.ok && f.options.every((o) => o.is_correct), true);
  const m = parseOptions("matching", "Pháp => Paris\nNhật => Tokyo", "");
  assert.equal(m.ok && m.options[1].match_text, "Tokyo");
  assert.equal(parseOptions("matching", "Pháp => Paris\nNhật", "").ok, false);
  assert.equal(parseOptions("matching", "Pháp => Paris", "").ok, false);
  assert.deepEqual(parseOptions("essay", "bỏ qua", ""), { ok: true, options: [] });
});

test("giới hạn số dòng", () => {
  const many = Array.from({ length: 21 }, (_, i) => `p${i}`).join("\n");
  assert.equal(parseOptions("fill_blank", many, "").ok, false);
});

test("nhận biết câu đã trả lời", () => {
  assert.equal(isAnswered("single", { option: "x" }), true);
  assert.equal(isAnswered("single", {}), false);
  assert.equal(isAnswered("multiple", { options: [] }), false);
  assert.equal(isAnswered("essay", { text: "  " }), false);
  assert.equal(isAnswered("matching", { pairs: { a: "b" } }), true);
  assert.equal(isAnswered("fill_blank", null), false);
});

test("định dạng đồng hồ và điểm", () => {
  assert.equal(formatCountdown(65_000), "01:05");
  assert.equal(formatCountdown(3_725_000), "1:02:05");
  assert.equal(formatCountdown(-5), "00:00");
  assert.equal(formatScore(null), "—");
  assert.equal(formatScore(8.5), "8,5");
});
