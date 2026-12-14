import Link from "next/link";
import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { Mascot } from "@/components/ui/Mascot";
import { CreateCourseForm } from "@/components/learning/CourseForms";
import { FlashcardDeck } from "@/components/learning/FlashcardDeck";
import { createFlashcardAction, createStudyNoteAction, deleteFlashcardAction, reviewFlashcardAction, deleteStudyNoteAction, updateStudyNoteAction } from "@/modules/learning/actions";
import { computeProgress } from "@/modules/learning/progress";
import { hasRoleAtLeast } from "@/modules/access/roles";

export const metadata: Metadata = { title: "Trung tâm học tập" };

const STATUS_LABEL: Record<string, string> = { draft: "Bản nháp", published: "Đã xuất bản", archived: "Đã lưu trữ" };

export default async function LearningPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();
  const isTeacher = hasRoleAtLeast(user.role, "teacher");

  if (!supabase) {
    return (
      <StatusBanner level="warning" title="Chưa kết nối cơ sở dữ liệu">
        Cần cấu hình Supabase để dùng khóa học. Xem README.
      </StatusBanner>
    );
  }

  const [{ data: courses, error }, { data: enrollments }, { data: lessons }, { data: progress }, { data: stats }, { data: notes }, { data: cards }] = await Promise.all([
    supabase
      .from("courses")
      .select("id, title, description, status, owner_id, created_at")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("enrollments").select("course_id").eq("user_id", user.id),
    supabase.from("lessons").select("id, course_id").limit(5000),
    supabase.from("lesson_progress").select("lesson_id, course_id").eq("user_id", user.id).limit(5000),
    supabase.from("my_learning_stats").select("total_xp, completed_lessons, active_today, current_streak").maybeSingle(),
    supabase.from("study_notes").select("id, title, body, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(10),
    supabase.from("flashcards").select("id, front, back, subject, due_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
  ]);

  const enrolled = new Set((enrollments ?? []).map((e) => e.course_id));
  const lessonsByCourse = new Map<string, string[]>();
  for (const l of lessons ?? []) lessonsByCourse.set(l.course_id, [...(lessonsByCourse.get(l.course_id) ?? []), l.id]);
  const doneIds = (progress ?? []).map((p) => p.lesson_id);

  const mine = (courses ?? []).filter((c) => enrolled.has(c.id));
  const taught = (courses ?? []).filter((c) => c.owner_id === user.id);
  const catalog = (courses ?? []).filter((c) => c.status === "published" && !enrolled.has(c.id) && c.owner_id !== user.id);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold">Trung tâm học tập</h1>
        <p className="text-sm text-plum-soft">Khóa học, bài học và tiến độ của bạn.</p>
      </header>

      {error && <StatusBanner level="danger" title="Không tải được danh sách khóa học." />}
      {sp.error === "note" && <StatusBanner level="danger" title="Không lưu được ghi chú">Hãy kiểm tra tiêu đề (bắt buộc) và thử lại.</StatusBanner>}
      {sp.error === "card" && <StatusBanner level="danger" title="Không lưu được thẻ ghi nhớ">Hãy nhập đủ mặt trước và mặt sau rồi thử lại.</StatusBanner>}

      <section aria-label="Thống kê học tập" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card><p className="text-xs text-plum-soft">Tổng XP</p><p className="mt-1 text-2xl font-extrabold">{stats?.total_xp ?? 0} ✦</p></Card>
        <Card><p className="text-xs text-plum-soft">Bài học hoàn thành</p><p className="mt-1 text-2xl font-extrabold">{stats?.completed_lessons ?? 0}</p></Card>
        <Card><p className="text-xs text-plum-soft">Chuỗi ngày học</p><p className="mt-1 text-2xl font-extrabold">{stats?.current_streak ?? 0} ngày</p></Card>
        <Card><p className="text-xs text-plum-soft">Hoạt động hôm nay</p><p className="mt-1 text-2xl font-extrabold">{stats?.active_today ? "Đã học ✓" : "Chưa học"}</p></Card>
      </section>

      <section className="grid gap-5 xl:grid-cols-2" aria-label="Công cụ tự học">
        <Card>
          <CardTitle className="mb-3">Thẻ ghi nhớ (Flashcards)</CardTitle>
          <FlashcardDeck cards={cards ?? []} deleteAction={deleteFlashcardAction} reviewAction={reviewFlashcardAction} />
          <form action={createFlashcardAction} className="mt-4 grid gap-2">
            <input name="subject" maxLength={80} placeholder="Chủ đề (ví dụ: Kinh tế vĩ mô)" className="min-h-10 rounded-xl border-2 border-blush px-3 text-sm" />
            <input name="front" required maxLength={1000} placeholder="Mặt trước – câu hỏi/khái niệm" className="min-h-10 rounded-xl border-2 border-blush px-3 text-sm" />
            <textarea name="back" required maxLength={3000} rows={2} placeholder="Mặt sau – đáp án/giải thích" className="rounded-xl border-2 border-blush px-3 py-2 text-sm" />
            <button className="min-h-10 rounded-xl bg-accent px-4 text-sm font-bold text-white" type="submit">Tạo thẻ ghi nhớ</button>
          </form>
        </Card>
        <Card>
          <CardTitle className="mb-3">Ghi chú cá nhân</CardTitle>
          <form action={createStudyNoteAction} className="grid gap-2">
            <input name="title" required maxLength={160} placeholder="Tiêu đề ghi chú" className="min-h-10 rounded-xl border-2 border-blush px-3 text-sm" />
            <textarea name="body" maxLength={12000} rows={4} placeholder="Nội dung ghi chú, công thức, điều cần nhớ…" className="rounded-xl border-2 border-blush px-3 py-2 text-sm" />
            <button className="min-h-10 rounded-xl bg-accent px-4 text-sm font-bold text-white" type="submit">Lưu ghi chú</button>
          </form>
          <ul className="mt-4 divide-y divide-blush">
            {(notes ?? []).map((note) => (
              <li key={note.id} className="py-3">
                <details>
                  <summary className="flex cursor-pointer list-none items-start gap-2">
                    <div className="min-w-0 flex-1"><p className="text-sm font-bold">{note.title}</p><p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs text-plum-soft">{note.body}</p></div>
                    <span className="text-xs font-bold text-accent-dark underline">Sửa</span>
                  </summary>
                  <form action={updateStudyNoteAction} className="mt-3 grid gap-2">
                    <input type="hidden" name="id" value={note.id} />
                    <input name="title" required maxLength={160} defaultValue={note.title} className="min-h-10 rounded-xl border-2 border-blush px-3 text-sm" />
                    <textarea name="body" maxLength={12000} rows={5} defaultValue={note.body} className="rounded-xl border-2 border-blush px-3 py-2 text-sm" />
                    <button className="min-h-10 rounded-xl bg-accent px-4 text-sm font-bold text-white" type="submit">Lưu thay đổi</button>
                  </form>
                  <form action={deleteStudyNoteAction} className="mt-2"><input type="hidden" name="id" value={note.id} /><button className="text-xs font-bold text-danger underline" type="submit">Xóa ghi chú</button></form>
                </details>
              </li>
            ))}
          </ul>
          {(notes ?? []).length === 0 && <p className="mt-3 text-xs text-plum-soft">Ghi chú được lưu riêng tư trong tài khoản của bạn.</p>}
        </Card>
      </section>

      <section aria-labelledby="mine" className="flex flex-col gap-3">
        <h2 id="mine" className="text-lg font-extrabold">
          Đang học
        </h2>
        {mine.length === 0 ? (
          <Card tone="pink" className="flex items-center gap-4">
            <Mascot size={72} mood="thinking" />
            <p className="text-sm">Bạn chưa ghi danh khóa học nào. Chọn một khóa học bên dưới để bắt đầu.</p>
          </Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {mine.map((c) => {
              const p = computeProgress(lessonsByCourse.get(c.id) ?? [], doneIds);
              return (
                <li key={c.id}>
                  <Link href={`/learning/${c.id}`} className="block">
                    <Card className="ev-press hover:bg-pink/40">
                      <p className="font-extrabold">{c.title}</p>
                      <div
                        className="mt-3 h-3 overflow-hidden rounded-full bg-mauve"
                        role="progressbar"
                        aria-valuenow={p.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Tiến độ ${c.title}`}
                      >
                        <div className="h-full rounded-full bg-accent" style={{ width: `${p.percent}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-plum-soft">
                        {p.total === 0 ? "Chưa có bài học" : `${p.done}/${p.total} bài · ${p.percent}%`}
                      </p>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="catalog" className="flex flex-col gap-3">
        <h2 id="catalog" className="text-lg font-extrabold">
          Khóa học đang mở
        </h2>
        {catalog.length === 0 ? (
          <p className="text-sm text-plum-soft">Hiện chưa có khóa học nào đang mở để ghi danh.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {catalog.map((c) => (
              <li key={c.id}>
                <Link href={`/learning/${c.id}`} className="block">
                  <Card className="ev-press hover:bg-pink/40">
                    <p className="flex items-center gap-2 font-extrabold">
                      <BookOpen className="size-4" aria-hidden /> {c.title}
                    </p>
                    {c.description && <p className="mt-1 line-clamp-2 text-sm text-plum-soft">{c.description}</p>}
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isTeacher && (
        <section aria-labelledby="teach" className="grid gap-5 lg:grid-cols-3">
          <div className="flex flex-col gap-3 lg:col-span-2">
            <h2 id="teach" className="text-lg font-extrabold">
              Khóa học tôi giảng dạy
            </h2>
            {taught.length === 0 ? (
              <p className="text-sm text-plum-soft">Bạn chưa tạo khóa học nào.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {taught.map((c) => (
                  <li key={c.id}>
                    <Link href={`/learning/${c.id}`} className="block">
                      <Card className="ev-press flex items-center justify-between gap-3 hover:bg-pink/40">
                        <span className="font-bold">{c.title}</span>
                        <span className="rounded-full bg-mauve px-3 py-1 text-xs font-bold">{STATUS_LABEL[c.status]}</span>
                      </Card>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Card>
            <CardTitle className="mb-3">Tạo khóa học mới</CardTitle>
            <CreateCourseForm />
          </Card>
        </section>
      )}
    </div>
  );
}
