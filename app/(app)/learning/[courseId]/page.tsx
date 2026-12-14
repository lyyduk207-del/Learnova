import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2, Circle, PlayCircle, ArrowUp, ArrowDown, Pencil } from "lucide-react";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { Button, LinkButton } from "@/components/ui/Button";
import { AddChapterForm, AddLessonForm } from "@/components/learning/CourseForms";
import {
  enrollAction,
  unenrollAction,
  setCourseStatusAction,
  renameChapterAction,
  deleteChapterAction,
  moveChapterAction,
  moveLessonAction,
} from "@/modules/learning/actions";
import { buildOutline, computeProgress, flattenLessons, nextLesson } from "@/modules/learning/progress";

export const metadata: Metadata = { title: "Chi tiết khóa học" };

const STATUS_LABEL: Record<string, string> = { draft: "Bản nháp", published: "Đã xuất bản", archived: "Đã lưu trữ" };

export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireUser();
  const { courseId } = await params;
  if (!z.string().uuid().safeParse(courseId).success) notFound();

  const supabase = await createClient();
  if (!supabase) notFound();

  // RLS: khóa học nháp của người khác sẽ không trả về, nên coi như không tồn tại.
  const { data: course } = await supabase
    .from("courses")
    .select("id, title, description, status, owner_id")
    .eq("id", courseId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!course) notFound();

  const [{ data: chapters }, { data: lessons }, { data: enrollment }, { data: progress }, { count: learners }] = await Promise.all([
    supabase.from("chapters").select("id, title, position").eq("course_id", courseId).order("position"),
    supabase.from("lessons").select("id, chapter_id, title, position").eq("course_id", courseId),
    supabase.from("enrollments").select("course_id").eq("course_id", courseId).eq("user_id", user.id).maybeSingle(),
    supabase.from("lesson_progress").select("lesson_id").eq("course_id", courseId).eq("user_id", user.id),
    supabase.from("enrollments").select("user_id", { count: "exact", head: true }).eq("course_id", courseId),
  ]);

  const outline = buildOutline(chapters ?? [], lessons ?? []);
  const flat = flattenLessons(outline);
  const done = new Set((progress ?? []).map((p) => p.lesson_id));
  const stats = computeProgress(flat.map((l) => l.id), done);
  const next = nextLesson(outline, done);

  const isManager = course.owner_id === user.id || user.role === "admin" || user.role === "super_admin";
  const enrolled = Boolean(enrollment);
  const canRead = enrolled || isManager;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <Link href="/learning" className="text-sm font-bold text-accent-dark underline">
          ← Trung tâm học tập
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold">{course.title}</h1>
          <span className="rounded-full bg-mauve px-3 py-1 text-xs font-bold">{STATUS_LABEL[course.status]}</span>
        </div>
        {course.description && <p className="mt-2 max-w-2xl whitespace-pre-line text-sm text-plum-soft">{course.description}</p>}
        {isManager && <p className="mt-1 text-xs text-plum-soft">{learners ?? 0} học viên đã ghi danh</p>}
      </header>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {canRead && flat.length > 0 && (
            <Card tone="pink">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">
                    {stats.done}/{stats.total} bài · {stats.percent}%
                  </p>
                  <div
                    className="mt-2 h-3 overflow-hidden rounded-full bg-white"
                    role="progressbar"
                    aria-valuenow={stats.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Tiến độ khóa học"
                  >
                    <div className="h-full rounded-full bg-accent" style={{ width: `${stats.percent}%` }} />
                  </div>
                </div>
                {next ? (
                  <LinkButton href={`/learning/${courseId}/lessons/${next.id}`}>
                    <PlayCircle className="size-4" aria-hidden /> {stats.done === 0 ? "Bắt đầu học" : "Học tiếp"}
                  </LinkButton>
                ) : (
                  <span className="text-sm font-bold text-success">Bạn đã hoàn thành mọi bài học</span>
                )}
              </div>
            </Card>
          )}

          {outline.length === 0 ? (
            <Card>
              <p className="text-sm text-plum-soft">Khóa học này chưa có nội dung.</p>
            </Card>
          ) : (
            outline.map((ch) => (
              <Card key={ch.id}>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <CardTitle>{ch.title}</CardTitle>
                  {isManager && (
                    <div className="flex shrink-0 items-center gap-1">
                      {(["up", "down"] as const).map((dir) => (
                        <form key={dir} action={moveChapterAction}>
                          <input type="hidden" name="courseId" value={courseId} />
                          <input type="hidden" name="chapterId" value={ch.id} />
                          <input type="hidden" name="dir" value={dir} />
                          <button type="submit" aria-label={dir === "up" ? "Chuyển chương lên" : "Chuyển chương xuống"} className="grid size-11 place-items-center rounded-xl hover:bg-pink">
                            {dir === "up" ? <ArrowUp className="size-4" aria-hidden /> : <ArrowDown className="size-4" aria-hidden />}
                          </button>
                        </form>
                      ))}
                    </div>
                  )}
                </div>
                {isManager && (
                  <details className="mb-2 text-sm">
                    <summary className="cursor-pointer text-xs font-bold text-accent-dark">Đổi tên / xóa chương</summary>
                    <form action={renameChapterAction} className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="courseId" value={courseId} />
                      <input type="hidden" name="chapterId" value={ch.id} />
                      <input name="title" required maxLength={160} defaultValue={ch.title} aria-label="Tên chương" className="min-h-11 flex-1 rounded-2xl border-2 border-blush bg-white px-3 text-sm" />
                      <Button type="submit" variant="secondary">
                        Lưu tên
                      </Button>
                    </form>
                    <form action={deleteChapterAction} className="mt-3 flex flex-wrap items-center gap-3">
                      <input type="hidden" name="courseId" value={courseId} />
                      <input type="hidden" name="chapterId" value={ch.id} />
                      <label className="flex items-center gap-2 text-xs font-bold">
                        <input type="checkbox" name="confirm" required className="size-5" /> Xóa chương này cùng {ch.lessons.length} bài học và tiến độ liên quan
                      </label>
                      <Button type="submit" variant="ghost">
                        Xóa chương
                      </Button>
                    </form>
                  </details>
                )}
                {ch.lessons.length === 0 ? (
                  <p className="text-sm text-plum-soft">Chương này chưa có bài học.</p>
                ) : (
                  <ol className="flex flex-col">
                    {[...ch.lessons]
                      .sort((a, b) => a.position - b.position)
                      .map((l) => (
                        <li key={l.id} className="flex items-center gap-1">
                          <div className="min-w-0 flex-1">
                          {canRead ? (
                            <Link
                              href={`/learning/${courseId}/lessons/${l.id}`}
                              className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-pink"
                            >
                              {done.has(l.id) ? (
                                <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Đã hoàn thành" />
                              ) : (
                                <Circle className="size-5 shrink-0 text-plum-soft" aria-label="Chưa hoàn thành" />
                              )}
                              {l.title}
                            </Link>
                          ) : (
                            <span className="flex min-h-11 items-center gap-2 px-2 text-sm text-plum-soft">
                              <Circle className="size-5 shrink-0" aria-hidden /> {l.title}
                            </span>
                          )}
                          </div>
                          {isManager && (
                            <div className="flex shrink-0 items-center">
                              {(["up", "down"] as const).map((dir) => (
                                <form key={dir} action={moveLessonAction}>
                                  <input type="hidden" name="courseId" value={courseId} />
                                  <input type="hidden" name="lessonId" value={l.id} />
                                  <input type="hidden" name="dir" value={dir} />
                                  <button type="submit" aria-label={dir === "up" ? "Chuyển bài lên" : "Chuyển bài xuống"} className="grid size-11 place-items-center rounded-xl hover:bg-pink">
                                    {dir === "up" ? <ArrowUp className="size-4" aria-hidden /> : <ArrowDown className="size-4" aria-hidden />}
                                  </button>
                                </form>
                              ))}
                              <Link href={`/learning/${courseId}/lessons/${l.id}/edit`} aria-label="Sửa bài học" className="grid size-11 place-items-center rounded-xl hover:bg-pink">
                                <Pencil className="size-4" aria-hidden />
                              </Link>
                            </div>
                          )}
                        </li>
                      ))}
                  </ol>
                )}
              </Card>
            ))
          )}
        </div>

        <div className="flex flex-col gap-4">
          {!isManager && (
            <Card>
              {enrolled ? (
                <form action={unenrollAction} className="flex flex-col gap-2">
                  <input type="hidden" name="courseId" value={courseId} />
                  <p className="text-sm font-bold text-success">Bạn đã ghi danh khóa học này.</p>
                  <Button type="submit" variant="secondary">
                    Hủy ghi danh
                  </Button>
                  <p className="text-xs text-plum-soft">Tiến độ đã lưu của bạn vẫn được giữ nếu ghi danh lại.</p>
                </form>
              ) : course.status === "published" ? (
                <form action={enrollAction} className="flex flex-col gap-2">
                  <input type="hidden" name="courseId" value={courseId} />
                  <p className="text-sm">Ghi danh để xem nội dung các bài học.</p>
                  <Button type="submit">Ghi danh học</Button>
                </form>
              ) : (
                <StatusBanner level="info" title="Khóa học này hiện không nhận ghi danh." />
              )}
            </Card>
          )}

          {isManager && (
            <>
              <Card>
                <CardTitle className="mb-2">Trạng thái khóa học</CardTitle>
                <form action={setCourseStatusAction} className="flex flex-col gap-2">
                  <input type="hidden" name="courseId" value={courseId} />
                  <div className="flex flex-wrap gap-2">
                    {(["draft", "published", "archived"] as const).map((s) => (
                      <button
                        key={s}
                        type="submit"
                        name="status"
                        value={s}
                        disabled={course.status === s}
                        className="ev-press min-h-10 rounded-xl border-2 border-blush bg-white px-3 text-xs font-bold hover:bg-pink disabled:bg-accent disabled:text-white"
                      >
                        {STATUS_LABEL[s]}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-plum-soft">Chỉ khóa học &ldquo;Đã xuất bản&rdquo; mới hiển thị cho học viên. Xuất bản là thao tác do bạn quyết định.</p>
                </form>
              </Card>
              <Card>
                <CardTitle className="mb-3">Thêm chương</CardTitle>
                <AddChapterForm courseId={courseId} />
              </Card>
              <Card>
                <CardTitle className="mb-3">Thêm bài học</CardTitle>
                <AddLessonForm courseId={courseId} chapters={outline.map((c) => ({ id: c.id, title: c.title }))} />
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
