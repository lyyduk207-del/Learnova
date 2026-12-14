"use client";

import { useActionState, useRef, useState } from "react";
import { UploadCloud, Link2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBanner } from "@/components/ui/Card";
import { uploadDocumentsAction, addLinkAction, type LibraryFormState } from "@/modules/library/actions";
import { ACCEPT_ATTR } from "@/modules/library/validation";

export type NodeOption = { id: string; label: string };

const inputCls =
  "min-h-11 w-full rounded-2xl border-2 border-blush bg-white px-3 text-sm placeholder:text-plum-soft/60 focus:border-accent";

function Feedback({ state }: { state: LibraryFormState }) {
  if (!state) return null;
  return (
    <div className="flex flex-col gap-2">
      {state.error && <StatusBanner level="danger" title={state.error} />}
      {state.message && <StatusBanner level="success" title={state.message} />}
      {state.details && (
        <ul className="list-disc pl-5 text-xs text-danger">
          {state.details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CommonFields({ nodes }: { nodes: NodeOption[] }) {
  return (
    <>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Phân loại
        <select name="nodeId" className={inputCls} defaultValue="">
          <option value="">(Chưa phân loại)</option>
          {nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Từ khóa (cách nhau bằng dấu phẩy)
        <input name="keywords" className={inputCls} placeholder="đạo hàm, giải tích" maxLength={400} />
      </label>
    </>
  );
}

export function UploadPanel({ nodes }: { nodes: NodeOption[] }) {
  const [tab, setTab] = useState<"file" | "link">("file");
  const [upState, upAction, upPending] = useActionState(uploadDocumentsAction, undefined);
  const [linkState, linkAction, linkPending] = useActionState(addLinkAction, undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const [count, setCount] = useState(0);
  const [over, setOver] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex gap-2">
        {(
          [
            ["file", "Tải tệp", UploadCloud],
            ["link", "Thêm liên kết", Link2],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`ev-press inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-sm font-bold ${
              tab === key ? "bg-accent text-white" : "bg-cream hover:bg-mauve"
            }`}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      {tab === "file" ? (
        <form action={upAction} className="flex flex-col gap-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              if (fileRef.current && e.dataTransfer.files.length) {
                fileRef.current.files = e.dataTransfer.files;
                setCount(e.dataTransfer.files.length);
              }
            }}
            className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center ${
              over ? "border-accent bg-pink" : "border-blush bg-cream"
            }`}
          >
            <UploadCloud className="size-8 text-accent-dark" aria-hidden />
            <p className="text-sm font-bold">Kéo thả tệp vào đây hoặc chọn từ máy</p>
            <p className="text-xs text-plum-soft">PDF, Word, PowerPoint, Excel, CSV, ảnh, video, âm thanh · tối đa 25 MB/tệp · 20 tệp/lần</p>
            <input
              ref={fileRef}
              name="files"
              type="file"
              multiple
              accept={ACCEPT_ATTR}
              onChange={(e) => setCount(e.target.files?.length ?? 0)}
              className="text-sm"
              aria-label="Chọn tệp"
            />
            <label className="text-xs text-plum-soft">
              Hoặc chọn cả thư mục:{" "}
              <input
                name="files"
                type="file"
                webkitdirectory=""
                onChange={(e) => setCount(e.target.files?.length ?? 0)}
                aria-label="Chọn thư mục"
              />
            </label>
            {count > 0 && <p className="text-sm font-semibold text-accent-dark">Đã chọn {count} tệp</p>}
          </div>
          <label className="flex flex-col gap-1 text-sm font-bold">
            Tiêu đề (chỉ áp dụng khi tải một tệp)
            <input name="title" className={inputCls} maxLength={200} placeholder="Mặc định lấy theo tên tệp" />
          </label>
          <CommonFields nodes={nodes} />
          <Feedback state={upState} />
          <Button type="submit" disabled={upPending}>
            {upPending ? "Đang tải lên…" : "Tải lên"}
          </Button>
        </form>
      ) : (
        <form action={linkAction} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-bold">
            Tiêu đề
            <input name="title" required className={inputCls} maxLength={200} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold">
            Liên kết (Canva, Google Drive, trang học tập…)
            <input name="url" type="url" required className={inputCls} placeholder="https://" />
          </label>
          <CommonFields nodes={nodes} />
          <Feedback state={linkState} />
          <Button type="submit" disabled={linkPending}>
            {linkPending ? "Đang lưu…" : "Lưu liên kết"}
          </Button>
        </form>
      )}
    </div>
  );
}
