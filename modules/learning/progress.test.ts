import { test } from "node:test";
import assert from "node:assert/strict";
import { reorder, computeProgress, nextLesson, neighbours, buildOutline, flattenLessons } from "./progress.ts";

const outline = buildOutline(
  [
    { id: "c2", title: "Chương 2", position: 2 },
    { id: "c1", title: "Chương 1", position: 1 },
  ],
  [
    { id: "l3", chapter_id: "c2", title: "Bài 3", position: 1 },
    { id: "l2", chapter_id: "c1", title: "Bài 2", position: 2 },
    { id: "l1", chapter_id: "c1", title: "Bài 1", position: 1 },
  ],
);

test("sắp xếp phẳng theo chương rồi bài", () => {
  assert.deepEqual(flattenLessons(outline).map((l) => l.id), ["l1", "l2", "l3"]);
});

test("tiến độ", () => {
  assert.deepEqual(computeProgress(["l1", "l2", "l3"], ["l1"]), { done: 1, total: 3, percent: 33 });
  assert.deepEqual(computeProgress([], []), { done: 0, total: 0, percent: 0 });
  // bài đã bị xóa khỏi khóa học không được tính
  assert.equal(computeProgress(["l1"], ["l1", "gone"]).percent, 100);
});

test("bài học tiếp theo chưa hoàn thành", () => {
  assert.equal(nextLesson(outline, ["l1"])?.id, "l2");
  assert.equal(nextLesson(outline, ["l1", "l2", "l3"]), null);
  assert.equal(nextLesson([], []), null);
});

test("bài trước/sau", () => {
  assert.equal(neighbours(outline, "l2").prev?.id, "l1");
  assert.equal(neighbours(outline, "l2").next?.id, "l3");
  assert.equal(neighbours(outline, "l1").prev, null);
  assert.deepEqual(neighbours(outline, "zzz"), { prev: null, next: null });
});

test("reorder: đổi chỗ lên/xuống, đánh số lại, bỏ qua biên", () => {
  const a = [{ id: "a", position: 1 }, { id: "b", position: 2 }, { id: "c", position: 3 }];
  assert.deepEqual(reorder(a, "b", "up"), [{ id: "b", position: 1 }, { id: "a", position: 2 }]);
  assert.deepEqual(reorder(a, "b", "down"), [{ id: "c", position: 2 }, { id: "b", position: 3 }]);
  assert.deepEqual(reorder(a, "a", "up"), []);
  assert.deepEqual(reorder(a, "c", "down"), []);
  assert.deepEqual(reorder(a, "zzz", "up"), []);
});

test("reorder: chịu được vị trí trùng và có khoảng trống", () => {
  const a = [{ id: "x", position: 5 }, { id: "y", position: 5 }, { id: "z", position: 9 }];
  const r = reorder(a, "z", "up");
  const final = new Map(a.map((i) => [i.id, i.position]));
  for (const c of r) final.set(c.id, c.position);
  const order = [...final.entries()].sort((p, q) => p[1] - q[1]).map((e) => e[0]);
  assert.deepEqual(order, ["x", "z", "y"]);
  assert.equal(new Set(final.values()).size, 3);
});
