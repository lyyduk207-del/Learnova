import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EditLessonForm } from "@/components/learning/CourseForms";
import { deleteLessonAction } from "@/modules/learning/actions";

export const metadata: Metadata = { title: "Sửa bài học" };

export default async function EditLessonPage({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const user = await requireUser("teacher");
  const { courseId, lessonId } = await params;
  const uuid = z.string().uuid();
  if (!uuid.safeParse(courseId).success || !uuid.safeParse(lessonId).success) notFound();
  const supabase = await createClient();
  if (!supabase) notFound();

  const { data: course } = await supabase.from("courses").select("owner_id, title").eq("id", courseId).maybeSingle();
  const isManager = course && (course.owner_id === user.id || user.role === "admin" || user.role === "super_admin");
  if (!course || !isManager) notFound();

  const { data: lesson } = await supabase.from("lessons").select("id, title").eq("id", lessonId).eq("course_id", courseId).maybeSingle();
  if (!lesson) notFound();
  const { data: content } = await supabase.from("lesson_contents").select("body, external_url").eq("lesson_id", lessonId).maybeSingle();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <header>
        <Link href={`/learning/${courseId}/lessons/${lessonId}`} className="text-sm font-bold text-accent-dark underline">
          ← {lesson.title}
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold">Sửa bài học</h1>
        <p className="text-xs text-plum-soft">{course.title}</p>
      </header>
      <Card>
        <EditLessonForm courseId={courseId} lessonId={lessonId} title={lesson.title} body={content?.body ?? ""} url={content?.external_url ?? ""} />
      </Card>
      <Card tone="pink">
        <CardTitle>Xóa bài học</CardTitle>
        <p className="mt-2 text-sm">Xóa bài học này cùng nội dung và tiến độ học của học viên ở bài này. Không thể hoàn tác.</p>
        <form action={deleteLessonAction} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="courseId" value={courseId} />
          <input type="hidden" name="lessonId" value={lessonId} />
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" name="confirm" required className="size-5" /> Tôi hiểu và muốn xóa bài học này
          </label>
          <Button type="submit" variant="secondary">
            Xóa bài học
          </Button>
        </form>
      </Card>
    </div>
  );
}
