"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { createTaxonomyNodeAction } from "@/modules/library/taxonomy-actions";
import type { NodeOption } from "./UploadPanel";

const inputCls = "min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm focus:border-accent";

export function TaxonomyForm({ nodes }: { nodes: NodeOption[] }) {
  const [state, action, pending] = useActionState(createTaxonomyNodeAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-bold">
        Thuộc mục cha
        <select name="parentId" className={inputCls} defaultValue="">
          <option value="">(Cấp cao nhất)</option>
          {nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-bold">
          Loại
          <input name="kind" required maxLength={40} className={inputCls} placeholder="Môn học, Khoa, Chủ đề…" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Cấu trúc
          <select name="scheme" className={inputCls} defaultValue="open">
            <option value="school">Phổ thông</option>
            <option value="university">Đại học</option>
            <option value="open">Tri thức mở</option>
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Tên
        <input name="name" required maxLength={120} className={inputCls} />
      </label>
      {state?.error && <StatusBanner level="danger" title={state.error} />}
      {state?.message && <StatusBanner level="success" title={state.message} />}
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Đang lưu…" : "Thêm mục phân loại"}
      </Button>
    </form>
  );
}
