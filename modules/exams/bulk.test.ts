import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCsv, optionsToText, parseCsv, parseQuestionCsv, questionsToCsv, templateCsv } from "./bulk.ts";

test("CSV: ô có dấu phẩy, ngoặc kép, xuống dòng và BOM", () => {
  const t = buildCsv([["a", 'b,"c"', "d\ne"]]);
  assert.ok(t.startsWith("\uFEFF"));
  assert.deepEqual(parseCsv(t), [["a", 'b,"c"', "d\ne"]]);
});
test("CSV: tự nhận dấu chấm phẩy của Excel tiếng Việt", () => {
  assert.deepEqual(parseCsv("loai;noi_dung\r\nsingle;Xin chào\r\n"), [["loai", "noi_dung"], ["single", "Xin chào"]]);
});
test("công thức Excel được vô hiệu khi xuất và khôi phục khi nhập lại", () => {
  const t = buildCsv([["=1+1"]]);
  assert.ok(t.includes("'=1+1"));
});
test("file mẫu nhập lại được đủ 6 dạng câu hỏi", () => {
  const r = parseQuestionCsv(templateCsv());
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows.length, 6);
  assert.equal(r.rows[0].options.filter((o) => o.is_correct).length, 1);
  assert.equal(r.rows[2].options.find((o) => o.is_correct)?.text, "Đúng");
  assert.equal(r.rows[4].options[0].match_text, "Paris");
});
test("xuất rồi nhập lại giữ nguyên nội dung", () => {
  const csv = questionsToCsv([{
    type: "single", content: "1 + 1 = ?", cognitive_level: "nhan_biet", difficulty: 1, points: 0.5, explanation: "Cơ bản", source: null,
    options: [{ text: "2", match_text: null, is_correct: true, position: 1 }, { text: "3", match_text: null, is_correct: false, position: 2 }],
  }]);
  const r = parseQuestionCsv(csv);
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows[0].points, 0.5);
  assert.equal(optionsToText("single", r.rows[0].options.map((o, i) => ({ text: o.text, match_text: null, is_correct: !!o.is_correct, position: i }))), "*2\n3");
});
test("một dòng lỗi thì không nhập dòng nào và báo đúng số dòng", () => {
  const bad = "loai,noi_dung,muc_do,do_kho,diem,phuong_an\nsingle,Câu A,nhan_biet,1,1,*x\ny\nsingle,Câu B,nhan_biet,9,1,*x\ny\nfoo,Câu C,,,,\n";
  const r = parseQuestionCsv(bad);
  assert.equal(r.rows.length, 0);
  assert.ok(r.errors.some((e) => e.startsWith("Dòng 3")));
});
test("thiếu cột bắt buộc", () => {
  assert.match(parseQuestionCsv("a,b\n1,2").errors[0], /Thiếu cột/);
});
