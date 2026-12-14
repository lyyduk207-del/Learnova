import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPathLabels, descendantIds, type TaxNode } from "./taxonomy.ts";

const n = (id: string, parent_id: string | null, name: string): TaxNode => ({ id, parent_id, kind: "x", name, position: 0 });
const nodes = [n("a", null, "Khối 12"), n("b", "a", "Toán"), n("c", "b", "Chương 1"), n("d", null, "Đại học")];

test("nhãn đường dẫn", () => {
  const m = buildPathLabels(nodes);
  assert.equal(m.get("c"), "Khối 12 › Toán › Chương 1");
  assert.equal(m.get("d"), "Đại học");
});

test("mục con cháu", () => {
  assert.deepEqual(descendantIds(nodes, "a").sort(), ["a", "b", "c"]);
  assert.deepEqual(descendantIds(nodes, "d"), ["d"]);
});

test("không lặp vô hạn khi dữ liệu có vòng", () => {
  const cyc = [n("x", "y", "X"), n("y", "x", "Y")];
  assert.equal(buildPathLabels(cyc).size, 2);
  assert.equal(descendantIds(cyc, "x").length, 2);
});
