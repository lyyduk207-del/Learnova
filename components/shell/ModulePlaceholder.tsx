import { LucideIcon } from "lucide-react";
import { Card, StatusBanner } from "@/components/ui/Card";
import { Mascot } from "@/components/ui/Mascot";

/**
 * Trang của phân hệ chưa được xây dựng. Hiển thị trạng thái trung thực:
 * không có nút giả, không có dữ liệu mẫu, không có thông báo thành công giả.
 */
export function ModulePlaceholder({
  title,
  icon: Icon,
  wave,
  summary,
  planned,
}: {
  title: string;
  icon: LucideIcon;
  wave: 2 | 3 | 4;
  summary: string;
  planned: string[];
}) {
  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-mauve">
          <Icon className="size-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-extrabold">{title}</h1>
          <p className="text-sm text-plum-soft">{summary}</p>
        </div>
      </header>

      <StatusBanner level="info" title={`Phân hệ này thuộc Đợt ${wave} và chưa được triển khai`}>
        Trang chưa có chức năng hoạt động nên không hiển thị dữ liệu hay nút thao tác. Phần nền tảng (đăng nhập, phân quyền,
        cơ sở dữ liệu) đã sẵn sàng để xây dựng tiếp.
      </StatusBanner>

      <Card tone="pink" className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <Mascot size={96} mood="thinking" className="ev-float" />
        <div>
          <h2 className="font-extrabold">Sẽ có trong phân hệ này</h2>
          <ul className="mt-2 grid list-disc gap-1 pl-5 text-sm sm:grid-cols-2">
            {planned.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}
