import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { GradeForm, SubmitForm } from "@/components/classes/ClassForms";
import { AttachmentList, type AttachmentRow } from "@/components/attachments/AttachmentList";

export const metadata: Metadata = { title: "Bài tập" };

const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
type Sub = { submission_id: string; full_name: string; content: string; late: boolean; submitted_at: string; score: number | null; feedback: string | null };

export default async function AssignmentPage({ params }: { params: Promise<{ classId: string; assignmentId: string }> }) {
  const user = await requireUser();
  const { classId, assignmentId } = await params;
  if (!z.string().uuid().safeParse(classId).success || !z.string().uuid().safeParse(assignmentId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();

  const { data: a } = await supabase
    .from("assignments")
    .select("id, class_id, title, instructions, due_at, max_points")
    .eq("id", assignmentId)
    .eq("class_id", classId)
    .maybeSingle();
  if (!a) notFound();
  const { data: cls } = await supabase.from("classes").select("owner_id").eq("id", classId).maybeSingle();
  const isManager = cls?.owner_id === user.id || user.role === "admin" || user.role === "super_admin";

  const header = (
    <header>
      <Link href={`/community/${classId}`} className="text-sm font-bold text-accent-dark underline">
        ← Lớp học
      </Link>
      <h1 className="mt-1 text-2xl font-extrabold">{a.title}</h1>
      <p className="text-xs text-plum-soft">
        {a.due_at ? `Hạn nộp: ${fmt(a.due_at)}` : "Không có hạn nộp"} · tối đa {a.max_points} điểm
      </p>
      {a.instructions && <p className="mt-3 max-w-2xl whitespace-pre-wrap text-sm">{a.instructions}</p>}
    </header>
  );

  if (isManager) {
    const { data } = await supabase.rpc("list_submissions", { p_assignment_id: assignmentId });
    const subs = (data ?? []) as Sub[];
    const { data: fileRows } = subs.length
      ? await supabase.from("submission_files").select("id, submission_id, file_name, size_bytes").in("submission_id", subs.map((s) => s.submission_id)).order("created_at")
      : { data: [] as (AttachmentRow & { submission_id: string })[] };
    const filesBySub = new Map<string, AttachmentRow[]>();
    for (const f of fileRows ?? []) filesBySub.set(f.submission_id, [...(filesBySub.get(f.submission_id) ?? []), f]);
    return (
      <div className="flex flex-col gap-5">
        {header}
        <h2 className="text-lg font-extrabold">Bài nộp ({subs.length})</h2>
        {subs.length === 0 && <p className="text-sm text-plum-soft">Chưa có học viên nào nộp bài.</p>}
        {subs.map((s) => (
          <Card key={s.submission_id}>
            <p className="font-extrabold">
              {s.full_name} {s.late && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-warning">Nộp muộn</span>}
            </p>
            <p className="text-xs text-plum-soft">Nộp lúc {fmt(s.submitted_at)}</p>
            <p className="mt-2 whitespace-pre-wrap rounded-2xl bg-cream p-3 text-sm">{s.content}</p>
            <AttachmentList files={filesBySub.get(s.submission_id) ?? []} kind="submission" back={`/community/${classId}/assignments/${assignmentId}`} />
            <div className="mt-3">
              <GradeForm classId={classId} assignmentId={assignmentId} submissionId={s.submission_id} max={Number(a.max_points)} score={s.score === null ? null : Number(s.score)} feedback={s.feedback} />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  const { data: mine } = await supabase
    .from("submissions")
    .select("id, content, late, submitted_at, score, feedback, graded_at")
    .eq("assignment_id", assignmentId)
    .eq("user_id", user.id)
    .maybeSingle();
  const { data: myFiles } = mine
    ? await supabase.from("submission_files").select("id, file_name, size_bytes").eq("submission_id", mine.id).order("created_at")
    : { data: [] as AttachmentRow[] };
  const overdue = a.due_at ? Date.parse(a.due_at) < Date.parse(new Date().toISOString()) : false;

  return (
    <div className="flex flex-col gap-5">
      {header}
      {mine?.graded_at && (
        <Card tone="pink">
          <CardTitle>
            Điểm: {mine.score}/{a.max_points}
          </CardTitle>
          {mine.feedback && <p className="mt-2 text-sm">{mine.feedback}</p>}
        </Card>
      )}
      {overdue && !mine && <StatusBanner level="warning" title="Đã quá hạn nộp">Bạn vẫn có thể nộp, bài sẽ được đánh dấu là nộp muộn.</StatusBanner>}
      {mine && <p className="text-xs text-plum-soft">Đã nộp lúc {fmt(mine.submitted_at)}{mine.late ? " (muộn)" : ""}.</p>}
      <Card>
        <AttachmentList files={(myFiles ?? []) as AttachmentRow[]} kind="submission" canRemove={!mine?.graded_at} back={`/community/${classId}/assignments/${assignmentId}`} />
        <SubmitForm classId={classId} assignmentId={assignmentId} current={mine?.content ?? ""} locked={Boolean(mine?.graded_at)} />
      </Card>
    </div>
  );
}
