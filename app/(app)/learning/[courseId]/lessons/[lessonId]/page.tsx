import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, ExternalLink, CheckCircle2 } from "lucide-react";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, StatusBanner } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { toggleLessonCompleteAction } from "@/modules/learning/actions";
import { buildOutline, neighbours } from "@/modules/learning/progress";

export const metadata: Metadata = { title: "Bài học" };

export default async function LessonPage({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const user = await requireUser();
  const { courseId, lessonId } = await params;
  const uuid = z.string().uuid();
  if (!uuid.safeParse(courseId).success || !uuid.safeParse(lessonId).success) notFound();

  const supabase = await createClient();
  if (!supabase) notFound();

  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, title, course_id, chapter_id")
    .eq("id", lessonId)
    .eq("course_id", courseId)
    .maybeSingle();
  if (!lesson) notFound();

  // RLS: chỉ người đã ghi danh hoặc người quản lý khóa học đọc được nội dung.
  const [{ data: content }, { data: course }, { data: chapters }, { data: lessons }, { data: progress }] = await Promise.all([
    supabase.from("lesson_contents").select("body, external_url").eq("lesson_id", lessonId).maybeSingle(),
    supabase.from("courses").select("title").eq("id", courseId).maybeSingle(),
    supabase.from("chapters").select("id, title, position").eq("course_id", courseId),
    supabase.from("lessons").select("id, chapter_id, title, position").eq("course_id", courseId),
    supabase.from("lesson_progress").select("lesson_id").eq("course_id", courseId).eq("user_id", user.id),
  ]);

  const isDone = (progress ?? []).some((p) => p.lesson_id === lessonId);
  const { prev, next } = neighbours(buildOutline(chapters ?? [], lessons ?? []), lessonId);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <header>
        <Link href={`/learning/${courseId}`} className="text-sm font-bold text-accent-dark underline">
          ← {course?.title ?? "Khóa học"}
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">{lesson.title}</h1>
      </header>

      {!content ? (
        <StatusBanner level="warning" title="Bạn chưa có quyền xem nội dung bài học này">
          Hãy ghi danh khóa học để xem nội dung.{" "}
          <Link href={`/learning/${courseId}`} className="font-bold underline">
            Về trang khóa học
          </Link>
        </StatusBanner>
      ) : (
        <Card>
          {/* Hiển thị dạng văn bản thuần (không render HTML) nên nội dung do người dùng nhập không thể chèn mã. */}
          {content.body ? (
            <div className="whitespace-pre-wrap break-words text-base leading-7">{content.body}</div>
          ) : (
            <p className="text-sm text-plum-soft">Bài học này chưa có nội dung văn bản.</p>
          )}
          {content.external_url && (
            <a
              href={content.external_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-accent-dark underline"
            >
              <ExternalLink className="size-4" aria-hidden /> Mở liên kết kèm theo
            </a>
          )}
        </Card>
      )}

      {content && (
        <form action={toggleLessonCompleteAction} className="flex items-center gap-3">
          <input type="hidden" name="courseId" value={courseId} />
          <input type="hidden" name="lessonId" value={lessonId} />
          <input type="hidden" name="done" value={isDone ? "1" : "0"} />
          <Button type="submit" variant={isDone ? "secondary" : "primary"}>
            <CheckCircle2 className="size-4" aria-hidden /> {isDone ? "Bỏ đánh dấu hoàn thành" : "Đánh dấu đã học xong"}
          </Button>
        </form>
      )}

      <nav className="flex justify-between gap-3" aria-label="Chuyển bài">
        {prev ? (
          <Link href={`/learning/${courseId}/lessons/${prev.id}`} className="flex min-h-11 items-center gap-1 text-sm font-bold hover:underline">
            <ChevronLeft className="size-4" aria-hidden /> {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`/learning/${courseId}/lessons/${next.id}`} className="flex min-h-11 items-center gap-1 text-sm font-bold hover:underline">
            {next.title} <ChevronRight className="size-4" aria-hidden />
          </Link>
        )}
      </nav>
    </div>
  );
}
