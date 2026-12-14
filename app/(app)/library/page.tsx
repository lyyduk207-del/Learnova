import Link from "next/link";
import type { Metadata } from "next";
import { FileText, Link2, Trash2, RotateCcw, Download, Search } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Mascot } from "@/components/ui/Mascot";
import { UploadPanel } from "@/components/library/UploadPanel";
import { TaxonomyForm } from "@/components/library/TaxonomyForm";
import { DocumentManage } from "@/components/library/DocumentManage";
import { setDocumentVisibilityAction } from "@/modules/library/actions";
import { trashDocumentAction, restoreDocumentAction } from "@/modules/library/actions";
import { deleteTaxonomyNodeAction } from "@/modules/library/taxonomy-actions";
import { buildPathLabels, descendantIds, type TaxNode } from "@/modules/library/taxonomy";
import { sanitizeSearch } from "@/modules/library/validation";
import { hasRoleAtLeast } from "@/modules/access/roles";

export const metadata: Metadata = { title: "Thư viện tri thức" };

type Search = { q?: string; node?: string; view?: string };

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const supabase = await createClient();
  const isAdmin = hasRoleAtLeast(user.role, "admin");
  const trash = sp.view === "trash";
  const q = sanitizeSearch(sp.q ?? "");

  if (!supabase) {
    return (
      <StatusBanner level="warning" title="Chưa kết nối cơ sở dữ liệu">
        Cần cấu hình Supabase để dùng thư viện. Xem README.
      </StatusBanner>
    );
  }

  const { data: nodeRows } = await supabase
    .from("taxonomy_nodes")
    .select("id, parent_id, kind, name, position")
    .is("deleted_at", null)
    .order("position")
    .order("name");
  const nodes: TaxNode[] = nodeRows ?? [];
  const labels = buildPathLabels(nodes);
  const nodeOptions = nodes.map((n) => ({ id: n.id, label: `${labels.get(n.id)} (${n.kind})` }));

  let query = supabase
    .from("documents")
    .select(
      "id, title, description, source_type, external_url, visibility, keywords, taxonomy_node_id, created_at, deleted_at, document_versions(version_no, file_name, size_bytes)",
    )
    .eq("owner_id", user.id) // trang này là thư viện cá nhân; admin vẫn chỉ thấy của mình ở đây
    .order("created_at", { ascending: false })
    .limit(100);

  query = trash ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
  if (sp.node && nodes.some((n) => n.id === sp.node)) query = query.in("taxonomy_node_id", descendantIds(nodes, sp.node));
  if (q) {
    // Tìm theo tên, mô tả và từ khóa. Tìm trong nội dung tệp cần bước trích xuất văn bản (chưa có).
    query = query.textSearch("search_vector", q, { type: "websearch", config: "simple" });
  }
  const { data: docs, error } = await query;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Thư viện tri thức</h1>
          <p className="text-sm text-plum-soft">Tài liệu cá nhân của bạn. Chỉ bạn xem được.</p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/library"
            className={`rounded-2xl px-4 py-2 text-sm font-bold ${!trash ? "bg-accent text-white" : "bg-white hover:bg-pink"}`}
          >
            Tài liệu
          </Link>
          <Link
            href="/library?view=trash"
            className={`rounded-2xl px-4 py-2 text-sm font-bold ${trash ? "bg-accent text-white" : "bg-white hover:bg-pink"}`}
          >
            Thùng rác
          </Link>
        </div>
      </header>

      <form method="get" className="flex flex-wrap gap-2" role="search">
        {trash && <input type="hidden" name="view" value="trash" />}
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-plum-soft" aria-hidden />
          <input
            name="q"
            defaultValue={q}
            placeholder="Tìm theo tên, mô tả, từ khóa và nội dung TXT/CSV…"
            aria-label="Tìm tài liệu"
            className="min-h-11 w-full rounded-2xl border-2 border-blush bg-white pl-9 pr-3 text-sm focus:border-accent"
          />
        </div>
        <select
          name="node"
          defaultValue={sp.node ?? ""}
          aria-label="Lọc theo phân loại"
          className="min-h-11 rounded-2xl border-2 border-blush bg-white px-3 text-sm"
        >
          <option value="">Mọi phân loại</option>
          {nodeOptions.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary">
          Tìm
        </Button>
      </form>

      {error && <StatusBanner level="danger" title="Không tải được danh sách tài liệu." />}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-3 lg:col-span-2">
          {docs && docs.length > 0 ? (
            <ul className="flex flex-col gap-3">
              {docs.map((d) => {
                const versions = [...(d.document_versions ?? [])].sort((a, b) => b.version_no - a.version_no);
                const latest = versions[0];
                const isLink = d.source_type === "link";
                return (
                  <li key={d.id}>
                    <Card className="flex items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-mauve">
                        {isLink ? <Link2 className="size-5" aria-hidden /> : <FileText className="size-5" aria-hidden />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold">{d.title}</p>
                        <p className="text-xs text-plum-soft">
                          {isLink ? (d.external_url ? new URL(d.external_url).hostname : "Liên kết") : latest ? `${latest.file_name} · ${formatSize(Number(latest.size_bytes))}` : "—"}
                          {d.taxonomy_node_id && labels.get(d.taxonomy_node_id) ? ` · ${labels.get(d.taxonomy_node_id)}` : ""}
                        </p>
                        {d.keywords.length > 0 && (
                          <p className="mt-1 flex flex-wrap gap-1">
                            {d.keywords.map((k: string) => (
                              <span key={k} className="rounded-full bg-pink px-2 py-0.5 text-[11px] font-semibold">
                                {k}
                              </span>
                            ))}
                          </p>
                        )}
                        {!trash && <DocumentManage id={d.id} title={d.title} description={d.description} nodeId={d.taxonomy_node_id} keywords={d.keywords ?? []} nodes={nodeOptions} isFile={!isLink} versions={versions} />}
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {!trash && isLink && d.external_url && (
                          <a
                            href={d.external_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ev-press rounded-xl p-2 hover:bg-pink"
                            aria-label={`Mở liên kết ${d.title}`}
                          >
                            <Link2 className="size-5" />
                          </a>
                        )}
                        {!trash && !isLink && latest && (
                          <>
                            {(latest.file_name.toLowerCase().endsWith(".pdf") || /\.(png|jpe?g|webp|gif)$/i.test(latest.file_name)) && <a href={`/library/${d.id}/preview`} target="_blank" rel="noopener noreferrer" className="ev-press rounded-xl p-2 hover:bg-pink" aria-label={`Xem trước ${d.title}`} title="Xem trước">
                              <FileText className="size-5" />
                            </a>}
                            <a href={`/library/${d.id}/download`} className="ev-press rounded-xl p-2 hover:bg-pink" aria-label={`Tải xuống ${d.title}`} title="Tải xuống">
                              <Download className="size-5" />
                            </a>
                          </>
                        )}
                        {!trash && hasRoleAtLeast(user.role, "teacher") && <form action={setDocumentVisibilityAction}>
                          <input type="hidden" name="id" value={d.id} />
                          <input type="hidden" name="visibility" value={d.visibility === "shared" ? "private" : "shared"} />
                          <button type="submit" className="ev-press rounded-xl px-2 py-2 text-[11px] font-bold hover:bg-pink" title="Chia sẻ cho người dùng đã đăng nhập">{d.visibility === "shared" ? "Đang chia sẻ" : "Chia sẻ"}</button>
                        </form>}
                        <form action={trash ? restoreDocumentAction : trashDocumentAction}>
                          <input type="hidden" name="id" value={d.id} />
                          <button
                            type="submit"
                            className="ev-press rounded-xl p-2 hover:bg-pink"
                            aria-label={trash ? `Khôi phục ${d.title}` : `Chuyển ${d.title} vào thùng rác`}
                            title={trash ? "Khôi phục" : "Chuyển vào thùng rác (có thể khôi phục)"}
                          >
                            {trash ? <RotateCcw className="size-5" /> : <Trash2 className="size-5" />}
                          </button>
                        </form>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Card tone="pink" className="flex items-center gap-4">
              <Mascot size={80} mood="sleepy" />
              <p className="text-sm">
                {q || sp.node
                  ? "Không tìm thấy tài liệu phù hợp."
                  : trash
                    ? "Thùng rác trống."
                    : "Thư viện của bạn còn trống. Hãy tải tệp đầu tiên lên nhé!"}
              </p>
            </Card>
          )}
        </div>

        {!trash && (
          <div className="flex flex-col gap-5">
            <Card>
              <CardTitle className="mb-3">Thêm tài liệu</CardTitle>
              <UploadPanel nodes={nodeOptions} />
            </Card>

            <Card>
              <CardTitle className="mb-2">Cấu trúc phân loại</CardTitle>
              {nodes.length === 0 ? (
                <p className="text-sm text-plum-soft">
                  Chưa có mục phân loại nào.{isAdmin ? " Hãy tạo mục đầu tiên bên dưới." : " Quản trị viên sẽ tạo cấu trúc phân loại."}
                </p>
              ) : (
                <ul className="mb-3 max-h-48 divide-y divide-blush/60 overflow-y-auto text-sm">
                  {nodes.map((n) => (
                    <li key={n.id} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="min-w-0 truncate">
                        {labels.get(n.id)} <span className="text-xs text-plum-soft">({n.kind})</span>
                      </span>
                      {isAdmin && (
                        <form action={deleteTaxonomyNodeAction}>
                          <input type="hidden" name="id" value={n.id} />
                          <button type="submit" className="text-xs font-bold text-danger underline" aria-label={`Xóa mục ${n.name}`}>
                            Xóa
                          </button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {isAdmin && <TaxonomyForm nodes={nodeOptions} />}
            </Card>
          </div>
        )}
      </div>

      <StatusBanner level="info" title="Lưu ý về chia sẻ và xem trước">
        Hiện có thể xem trước PDF/hình ảnh, cập nhật thông tin và tải phiên bản mới. Chia sẻ là chế độ hiển thị cho người dùng đã đăng nhập; chỉ giáo viên trở lên được bật. Tìm kiếm trong nội dung tệp, trích xuất OCR và nhập hàng loạt vẫn cần triển khai thêm.
      </StatusBanner>
    </div>
  );
}
