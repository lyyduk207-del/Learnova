import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { AssignmentForm, PostForm } from "@/components/classes/ClassForms";
import { deletePostAction, leaveClassAction, regenerateCodeAction, removeMemberAction, setClassStatusAction } from "@/modules/classes/actions";

export const metadata: Metadata = { title: "Lớp học" };

const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function ClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const user = await requireUser();
  const { classId } = await params;
  if (!z.string().uuid().safeParse(classId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();

  const { data: cls } = await supabase.from("classes").select("id, name, description, status, owner_id").eq("id", classId).maybeSingle();
  if (!cls) notFound();
  const isManager = cls.owner_id === user.id || user.role === "admin" || user.role === "super_admin";

  const [{ data: posts }, { data: assignments }, mySubs, members, code] = await Promise.all([
    supabase.rpc("list_class_posts", { cid: classId }),
    supabase.from("assignments").select("id, title, due_at, max_points, created_at").eq("class_id", classId).order("created_at", { ascending: false }),
    supabase.from("submissions").select("assignment_id, score, late").eq("user_id", user.id),
    isManager ? supabase.rpc("list_class_members", { cid: classId }) : Promise.resolve({ data: [] }),
    isManager ? supabase.rpc("get_join_code", { cid: classId }) : Promise.resolve({ data: null }),
  ]);
  const subByAsg = new Map((mySubs.data ?? []).map((s) => [s.assignment_id, s]));
  type Post = { id: string; author_id: string; author_name: string; author_role: string; body: string; created_at: string };
  type Member = { user_id: string; full_name: string; joined_at: string };

  return (
    <div className="flex flex-col gap-5">
      <header>
        <Link href="/community" className="text-sm font-bold text-accent-dark underline">
          ← Cộng đồng và lớp học
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold">{cls.name}</h1>
          {cls.status === "archived" && <span className="rounded-full bg-mauve px-3 py-1 text-xs font-bold">Đã lưu trữ</span>}
        </div>
        {cls.description && <p className="mt-2 max-w-2xl whitespace-pre-line text-sm text-plum-soft">{cls.description}</p>}
      </header>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardTitle>Bài tập ({assignments?.length ?? 0})</CardTitle>
            {(assignments ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-plum-soft">Chưa có bài tập nào.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {(assignments ?? []).map((a) => {
                  const s = subByAsg.get(a.id);
                  return (
                    <li key={a.id}>
                      <Link href={`/community/${classId}/assignments/${a.id}`} className="block rounded-2xl bg-cream p-3 hover:bg-pink/50">
                        <p className="font-bold">{a.title}</p>
                        <p className="text-xs text-plum-soft">
                          {a.due_at ? `Hạn: ${fmt(a.due_at)}` : "Không có hạn nộp"} · {a.max_points} điểm
                          {!isManager && (s ? (s.score !== null ? ` · đã chấm ${s.score}/${a.max_points}` : s.late ? " · đã nộp (muộn)" : " · đã nộp") : " · chưa nộp")}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <CardTitle>Bảng tin lớp</CardTitle>
            <div className="mt-3">
              <PostForm classId={classId} />
            </div>
            <ul className="mt-4 flex flex-col gap-3">
              {((posts ?? []) as Post[]).length === 0 && <li className="text-sm text-plum-soft">Chưa có bài đăng nào.</li>}
              {((posts ?? []) as Post[]).map((p) => (
                <li key={p.id} className="rounded-2xl bg-cream p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-plum-soft">
                      <b className="text-plum">{p.author_name}</b>
                      {p.author_role !== "student" && " (giáo viên)"} · {fmt(p.created_at)}
                    </p>
                    {(isManager || p.author_id === user.id) && (
                      <form action={deletePostAction}>
                        <input type="hidden" name="postId" value={p.id} />
                        <input type="hidden" name="classId" value={classId} />
                        <button type="submit" className="min-h-11 px-2 text-xs font-bold text-danger">
                          Xóa
                        </button>
                      </form>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{p.body}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          {isManager ? (
            <>
              <Card tone="pink">
                <CardTitle>Mã tham gia lớp</CardTitle>
                <p className="mt-2 select-all rounded-2xl bg-white p-3 text-center font-mono text-xl font-extrabold tracking-widest">{String(code.data ?? "—")}</p>
                <p className="mt-2 text-xs text-plum-soft">Ai có mã này đều vào được lớp. Đổi mã nếu bị lộ; mã cũ sẽ hết hiệu lực nhưng thành viên hiện tại vẫn ở lại.</p>
                <form action={regenerateCodeAction} className="mt-3">
                  <input type="hidden" name="classId" value={classId} />
                  <Button type="submit" variant="secondary">
                    Đổi mã mới
                  </Button>
                </form>
              </Card>
              <Card>
                <CardTitle>Giao bài tập</CardTitle>
                <div className="mt-3">
                  <AssignmentForm classId={classId} />
                </div>
              </Card>
              <Card>
                <CardTitle>Thành viên ({((members.data ?? []) as Member[]).length})</CardTitle>
                <ul className="mt-3 flex flex-col gap-1 text-sm">
                  {((members.data ?? []) as Member[]).length === 0 && <li className="text-plum-soft">Chưa có học viên.</li>}
                  {((members.data ?? []) as Member[]).map((m) => (
                    <li key={m.user_id} className="flex items-center justify-between gap-2">
                      <span>{m.full_name}</span>
                      <form action={removeMemberAction}>
                        <input type="hidden" name="classId" value={classId} />
                        <input type="hidden" name="userId" value={m.user_id} />
                        <button type="submit" className="min-h-11 px-2 text-xs font-bold text-danger">
                          Mời ra
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              </Card>
              <Card>
                <form action={setClassStatusAction}>
                  <input type="hidden" name="classId" value={classId} />
                  <input type="hidden" name="status" value={cls.status === "active" ? "archived" : "active"} />
                  <Button type="submit" variant="secondary">
                    {cls.status === "active" ? "Lưu trữ lớp (đóng mã tham gia)" : "Mở lại lớp"}
                  </Button>
                </form>
              </Card>
            </>
          ) : (
            <Card>
              <form action={leaveClassAction}>
                <input type="hidden" name="classId" value={classId} />
                <Button type="submit" variant="secondary">
                  Rời lớp
                </Button>
              </form>
              <p className="mt-2 text-xs text-plum-soft">Bài đã nộp vẫn được giữ lại cho giáo viên.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
