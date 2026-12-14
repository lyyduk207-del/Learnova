import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseOutline } from "./outline.ts";
import { buildPptx } from "./pptx.ts";

test("phân tích dàn ý: tiêu đề, slide, ý chính, dòng không dấu", () => {
  const r = parseOutline("# Hàm số\n## Định nghĩa\n- Tập xác định\n* Tập giá trị\nMột dòng thường\n## Ví dụ\n• y = x²");
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.deck.title, "Hàm số");
    assert.equal(r.deck.slides.length, 2);
    assert.deepEqual(r.deck.slides[0].bullets, ["Tập xác định", "Tập giá trị", "Một dòng thường"]);
    assert.deepEqual(r.deck.slides[1].bullets, ["y = x²"]);
  }
});

test("không có tiêu đề # thì lấy tiêu đề slide đầu; ý đứng trước slide được gom vào slide mặc định", () => {
  const a = parseOutline("## Mở đầu\n- a");
  assert.equal(a.ok && a.deck.title, "Mở đầu");
  const b = parseOutline("- chỉ có ý");
  assert.equal(b.ok && b.deck.slides[0].title, "Nội dung");
});

test("từ chối đầu vào xấu", () => {
  assert.equal(parseOutline("").ok, false);
  assert.equal(parseOutline("# chỉ tiêu đề").ok, false);
  assert.equal(parseOutline(Array.from({ length: 41 }, (_, i) => `## S${i}`).join("\n")).ok, false);
  assert.equal(parseOutline("## A\n" + Array.from({ length: 13 }, (_, i) => `- y${i}`).join("\n")).ok, false);
  assert.equal(parseOutline("## A\n- " + "x".repeat(301)).ok, false);
  assert.equal(parseOutline("x".repeat(20001)).ok, false);
});

test("tạo tệp .pptx hợp lệ với đúng số slide (1 bìa + n nội dung) và có tiếng Việt", async () => {
  const r = parseOutline("# Bài giảng Toán\n## Đạo hàm\n- Định nghĩa\n- Ý nghĩa hình học\n## Ứng dụng\n- Tính đơn điệu");
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const buf = await buildPptx(r.deck);
  assert.equal(buf.subarray(0, 2).toString(), "PK");
  const dir = mkdtempSync(join(tmpdir(), "pptx-"));
  try {
    const f = join(dir, "a.pptx");
    writeFileSync(f, buf);
    const list = execFileSync("python3", ["-I", "-c", "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print('\\n'.join(z.namelist()));print('==');print(z.read('ppt/slides/slide2.xml').decode('utf8'))", f]).toString();
    const names = list.split("==")[0].split("\n").filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    assert.equal(names.length, 3);
    assert.match(list, /Đạo hàm/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
