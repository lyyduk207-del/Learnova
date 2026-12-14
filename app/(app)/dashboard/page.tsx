import Link from "next/link";
import type { Metadata } from "next";
import { Library, GraduationCap, ClipboardCheck, Sparkles, Shield, Users } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { Mascot } from "@/components/ui/Mascot";
import { hasRoleAtLeast, ROLE_LABEL } from "@/modules/access/roles";
import { computeProgress } from "@/modules/learning/progress";

export const metadata: Metadata = { title: "Trang chủ" };

function greeting(hour: number) {
  if (hour < 11) return "Chào buổi sáng";
  if (hour < 14) return "Chào buổi trưa";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  const { error } = await searchParams;
  const supabase = await createClient();

  // Dữ liệu thật: thông báo chưa đọc của chính người dùng (RLS đảm bảo chỉ thấy của mình).
  const { data: notifications } = supabase
    ? await supabase
        .from("notifications")
        .select("id, title, level, created_at, href")
        .is("read_at", null)
        .order("created_at", { ascending: false })
        .limit(5)
    : { data: null };


  // Dữ liệu học tập thật của chính người dùng (RLS giới hạn theo người dùng).
  const base = new Date();
  const nowIso = base.toISOString();
  const in14 = new Date(base.getTime() + 14 * 86400_000).toISOString();
  const [enr, prog, openAttempts, myClasses, mySubs] = supabase
    ? await Promise.all([
        supabase.from("enrollments").select("course_id, courses(title)").eq("user_id", user.id).limit(20),
        supabase.from("lesson_progress").select("lesson_id, course_id").eq("user_id", user.id).limit(2000),
        supabase.from("exam_attempts").select("id, exam_id, deadline_at, exams(title)").eq("user_id", user.id).eq("status", "in_progress").gt("deadline_at", nowIso).limit(5),
        supabase.from("class_members").select("class_id").eq("user_id", user.id).limit(50),
        supabase.from("submissions").select("assignment_id").eq("user_id", user.id).limit(500),
      ])
    : [null, null, null, null, null];
  const courseIds = (enr?.data ?? []).map((e) => e.course_id);
  const lessonRows = supabase && courseIds.length ? (await supabase.from("lessons").select("id, course_id").in("course_id", courseIds).limit(3000)).data ?? [] : [];
  const courseProgress = (enr?.data ?? []).map((e) => {
    const ids = lessonRows.filter((l) => l.course_id === e.course_id).map((l) => l.id);
    const done = (prog?.data ?? []).filter((p) => p.course_id === e.course_id).map((p) => p.lesson_id);
    const c = e.courses as unknown as { title: string } | null;
    return { id: e.course_id, title: c?.title ?? "Khóa học", ...computeProgress(ids, done) };
  });
  const classIds = (myClasses?.data ?? []).map((c) => c.class_id);
  const submitted = new Set((mySubs?.data ?? []).map((s) => s.assignment_id));
  const dueSoon =
    supabase && classIds.length
      ? ((await supabase.from("assignments").select("id, class_id, title, due_at").in("class_id", classIds).gt("due_at", nowIso).lt("due_at", in14).order("due_at").limit(10)).data ?? []).filter((a) => !submitted.has(a.id))
      : [];
  const fmtDue = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("vi-VN", { hour: "numeric", hour12: false, timeZone: "Asia/Ho_Chi_Minh" }).format(now),
  );
  const dateLabel = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(now);

  const firstName = user.fullName.split(" ").slice(-1)[0];

  const shortcuts: { href: string; label: string; icon: typeof Library; wave: number; ready?: boolean }[] = [
    { href: "/library", ready: true, label: "Thư viện tài liệu", icon: Library, wave: 2 },
    { href: "/learning", ready: true, label: "Khóa học", icon: GraduationCap, wave: 2 },
    { href: "/exams", ready: true, label: "Khảo thí", icon: ClipboardCheck, wave: 2 },
    { href: "/ai", ready: true, label: "Trợ lý AI", icon: Sparkles, wave: 3 },
    { href: "/community", ready: true, label: "Cộng đồng", icon: Users, wave: 3 },
    ...(hasRoleAtLeast(user.role, "admin") ? [{ href: "/admin", label: "Quản trị", icon: Shield, wave: 1 }] : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      {error === "forbidden" && (
        <StatusBanner level="danger" title="Bạn không có quyền truy cập trang đó." />
      )}

      <Card tone="pink" className="relative overflow-hidden">
        <div className="flex items-center gap-4">
          <Mascot size={88} className="ev-float" />
          <div>
            <p className="text-sm text-plum-soft capitalize">{dateLabel}</p>
            <h1 className="text-2xl font-extrabold sm:text-3xl">
              {greeting(hour)}, {firstName}!
            </h1>
            <p className="mt-1 text-sm text-plum-soft">Vai trò hiện tại: {ROLE_LABEL[user.role]}</p>
          </div>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle>Lối tắt</CardTitle>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {shortcuts.map((s) => {
              const Icon = s.icon;
              return (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    className="ev-press flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-cream p-3 text-center text-sm font-bold hover:bg-mauve"
                  >
                    <Icon className="size-6" aria-hidden />
                    {s.label}
                    {s.wave > 1 && !s.ready && <span className="text-[10px] font-semibold text-plum-soft">Đợt {s.wave} · chưa mở</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <CardTitle>Thông báo mới</CardTitle>
            <Link href="/notifications" className="text-xs font-bold text-accent-dark underline">
              Xem tất cả
            </Link>
          </div>
          {notifications && notifications.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-2">
              {notifications.map((n) => (
                <li key={n.id} className="rounded-xl bg-cream px-3 py-2 text-sm font-semibold">
                  {n.title}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-plum-soft">Bạn không có thông báo chưa đọc.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardTitle>Tiến độ học tập</CardTitle>
          {courseProgress.length === 0 ? (
            <p className="mt-3 text-sm text-plum-soft">Bạn chưa ghi danh khóa học nào. Vào mục Học tập để bắt đầu.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-3">
              {courseProgress.map((c) => (
                <li key={c.id}>
                  <Link href={`/learning/${c.id}`} className="block">
                    <div className="flex items-center justify-between gap-2 text-sm font-bold">
                      <span className="truncate">{c.title}</span>
                      <span className="shrink-0 text-xs text-plum-soft">
                        {c.done}/{c.total} bài · {c.percent}%
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-mauve" role="progressbar" aria-valuenow={c.percent} aria-valuemin={0} aria-valuemax={100} aria-label={`Tiến độ ${c.title}`}>
                      <div className="h-full rounded-full bg-accent" style={{ width: `${c.percent}%` }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-plum-soft">XP và streak chưa được triển khai.</p>
        </Card>
        <Card>
          <CardTitle>Việc cần làm</CardTitle>
          {(openAttempts?.data ?? []).length === 0 && dueSoon.length === 0 ? (
            <p className="mt-3 text-sm text-plum-soft">Không có bài thi đang làm dở hay bài tập sắp đến hạn trong 14 ngày tới.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {(openAttempts?.data ?? []).map((a) => {
                const ex = a.exams as unknown as { title: string } | null;
                return (
                  <li key={a.id}>
                    <Link href={`/exams/${a.exam_id}/take/${a.id}`} className="block rounded-xl bg-amber-50 px-3 py-2 font-semibold">
                      Bài thi đang làm dở: {ex?.title ?? "Đề thi"} <span className="text-xs font-normal text-plum-soft">(hết giờ lúc {fmtDue(a.deadline_at)})</span>
                    </Link>
                  </li>
                );
              })}
              {dueSoon.map((a) => (
                <li key={a.id}>
                  <Link href={`/community/${a.class_id}/assignments/${a.id}`} className="block rounded-xl bg-cream px-3 py-2 font-semibold">
                    Bài tập chưa nộp: {a.title} <span className="text-xs font-normal text-plum-soft">(hạn {fmtDue(a.due_at as string)})</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
