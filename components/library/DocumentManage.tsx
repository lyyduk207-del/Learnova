"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { updateDocumentAction, uploadDocumentVersionAction, type LibraryFormState } from "@/modules/library/actions";
import type { NodeOption } from "@/components/library/UploadPanel";

const inputClass = "min-h-10 w-full rounded-xl border-2 border-blush bg-white px-3 text-sm focus:border-accent";

export function DocumentManage({
  id, title, description, nodeId, keywords, nodes, isFile, versions,
}: {
  id: string; title: string; description: string | null; nodeId: string | null;
  keywords: string[]; nodes: NodeOption[]; isFile: boolean;
  versions: { version_no: number; file_name: string; size_bytes: number }[];
}) {
  const [metaState, metaAction, metaPending] = useActionState<LibraryFormState, FormData>(updateDocumentAction, undefined);
  const [versionState, versionAction, versionPending] = useActionState<LibraryFormState, FormData>(uploadDocumentVersionAction, undefined);
  return (
    <details className="mt-3 rounded-xl border border-blush bg-cream/70 p-3">
      <summary className="cursor-pointer text-xs font-extrabold text-accent-dark">Chỉnh sửa · phiên bản</summary>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <form action={metaAction} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={id} />
          <label className="flex flex-col gap-1 text-xs font-bold">Tiêu đề
            <input className={inputClass} name="title" defaultValue={title} maxLength={200} required />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold">Mô tả
            <textarea className={inputClass} name="description" defaultValue={description ?? ""} maxLength={2000} rows={2} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold">Phân loại
            <select className={inputClass} name="nodeId" defaultValue={nodeId ?? ""}>
              <option value="">Chưa phân loại</option>
              {nodes.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold">Từ khóa (phân cách bằng dấu phẩy)
            <input className={inputClass} name="keywords" defaultValue={keywords.join(", ")} maxLength={400} />
          </label>
          {metaState?.error && <StatusBanner level="danger" title={metaState.error} />}
          {metaState?.message && <StatusBanner level="success" title={metaState.message} />}
          <Button type="submit" disabled={metaPending}>{metaPending ? "Đang lưu…" : "Lưu thông tin"}</Button>
        </form>
        {isFile && <div className="flex flex-col gap-2">
          <p className="text-xs font-extrabold">Lịch sử phiên bản</p>
          <ul className="divide-y divide-blush rounded-xl border border-blush bg-white px-3">
            {versions.map((version) => <li key={version.version_no} className="flex items-center justify-between gap-2 py-2 text-xs">
              <span className="min-w-0 truncate">v{version.version_no} · {version.file_name}</span>
              <a className="shrink-0 font-bold text-accent underline" href={`/library/${id}/download?version=${version.version_no}`}>Tải</a>
            </li>)}
          </ul>
          <form action={versionAction} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={id} />
          <p className="text-xs font-extrabold">Tải phiên bản mới</p>
          <p className="text-xs text-plum-soft">Tệp cũ được giữ lại trong lịch sử; giới hạn 25 MB, định dạng theo danh sách hỗ trợ.</p>
          <input className="text-xs" type="file" name="file" required />
          {versionState?.error && <StatusBanner level="danger" title={versionState.error} />}
          {versionState?.message && <StatusBanner level="success" title={versionState.message} />}
          <Button type="submit" variant="secondary" disabled={versionPending}>{versionPending ? "Đang tải…" : "Tải phiên bản mới"}</Button>
          </form>
        </div>}
      </div>
    </details>
  );
}
