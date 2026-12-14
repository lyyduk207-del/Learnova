import { Paperclip, Trash2 } from "lucide-react";
import { removeAttachmentAction } from "@/modules/attachments/actions";
import { formatBytes } from "@/modules/attachments/validation";

export type AttachmentRow = { id: string; file_name: string; size_bytes: number };

/** Danh sách tệp đính kèm: liên kết tải xuống (qua route kiểm tra quyền) và nút xóa khi được phép. */
export function AttachmentList({ files, kind, canRemove = false, back }: { files: AttachmentRow[]; kind: "submission" | "feedback"; canRemove?: boolean; back: string }) {
  if (files.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-col gap-2" aria-label="Tệp đính kèm">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-2 rounded-xl bg-cream px-3 py-2 text-sm">
          <Paperclip className="size-4 shrink-0 text-plum-soft" aria-hidden />
          <a href={`/attachments/${kind}/${f.id}`} className="min-w-0 flex-1 break-all font-semibold text-accent-dark underline">
            {f.file_name}
          </a>
          <span className="shrink-0 text-xs text-plum-soft">{formatBytes(Number(f.size_bytes))}</span>
          {canRemove && (
            <form action={removeAttachmentAction}>
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="id" value={f.id} />
              <input type="hidden" name="back" value={back} />
              <button type="submit" className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-danger" aria-label={`Xóa tệp ${f.file_name}`}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
