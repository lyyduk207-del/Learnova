export type TaxNode = { id: string; parent_id: string | null; kind: string; name: string; position: number };

/** Dựng nhãn đường dẫn "Khối 12 › Toán › Chương 1" cho từng mục, có chống vòng lặp. */
export function buildPathLabels(nodes: TaxNode[]): Map<string, string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, string>();
  for (const n of nodes) {
    const parts: string[] = [];
    const seen = new Set<string>();
    let cur: TaxNode | undefined = n;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      parts.unshift(cur.name);
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
    out.set(n.id, parts.join(" › "));
  }
  return out;
}

/** Id của mục và mọi mục con (để lọc theo một cấp phân loại). */
export function descendantIds(nodes: TaxNode[], rootId: string): string[] {
  const children = new Map<string, string[]>();
  for (const n of nodes) {
    if (n.parent_id) children.set(n.parent_id, [...(children.get(n.parent_id) ?? []), n.id]);
  }
  const result: string[] = [];
  const stack = [rootId];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    stack.push(...(children.get(id) ?? []));
  }
  return result;
}
