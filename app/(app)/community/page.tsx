import Link from "next/link";
import type { Metadata } from "next";
import { Users } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, StatusBanner } from "@/components/ui/Card";
import { Mascot } from "@/components/ui/Mascot";
import { CreateClassForm, JoinClassForm } from "@/components/classes/ClassForms";
import { hasRoleAtLeast } from "@/modules/access/roles";

export const metadata: Metadata = { title: "Cộng đồng và lớp học" };

export default async function CommunityPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const isTeacher = hasRoleAtLeast(user.role, "teacher");
  if (!supabase) return <StatusBanner level="warning" title="Chưa kết nối cơ sở dữ liệu">Cần cấu hình Supabase để dùng lớp học. Xem README.</StatusBanner>;

  // Chỉ chọn cột cho phép: mã lớp bị ẩn khỏi truy vấn trực tiếp.
  const { data: classes } = await supabase
    .from("classes")
    .select("id, name, description, status, owner_id")
    .order("created_at", { ascending: false })
    .limit(100);
  const mine = (classes ?? []).filter((c) => c.owner_id === user.id);
  const joined = (classes ?? []).filter((c) => c.owner_id !== user.id);

  const list = (items: typeof mine, empty: string) =>
    items.length === 0 ? (
      <Card tone="pink" className="flex items-center gap-4">
        <Mascot size={72} mood="thinking" />
        <p className="text-sm">{empty}</p>
      </Card>
    ) : (
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((c) => (
          <li key={c.id}>
            <Link href={`/community/${c.id}`} className="block">
              <Card className="ev-press hover:bg-pink/40">
                <p className="flex items-center gap-2 font-extrabold">
                  <Users className="size-4" aria-hidden /> {c.name}
                </p>
                {c.description && <p className="mt-1 line-clamp-2 text-sm text-plum-soft">{c.description}</p>}
                {c.status === "archived" && <p className="mt-1 text-xs font-bold text-plum-soft">Đã lưu trữ</p>}
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold">Cộng đồng và lớp học</h1>
        <p className="text-sm text-plum-soft">Lớp học, bài đăng, giao bài và nộp bài.</p>
      </header>
      {isTeacher && (
        <section className="flex flex-col gap-3" aria-labelledby="mine">
          <h2 id="mine" className="text-lg font-extrabold">
            Lớp tôi dạy
          </h2>
          {list(mine, "Bạn chưa tạo lớp nào.")}
        </section>
      )}
      <section className="flex flex-col gap-3" aria-labelledby="joined">
        <h2 id="joined" className="text-lg font-extrabold">
          Lớp tôi tham gia
        </h2>
        {list(joined, "Bạn chưa tham gia lớp nào. Nhập mã lớp ở khung bên dưới.")}
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle>Tham gia lớp bằng mã</CardTitle>
          <div className="mt-3">
            <JoinClassForm />
          </div>
        </Card>
        {isTeacher && (
          <Card>
            <CardTitle>Tạo lớp mới</CardTitle>
            <div className="mt-3">
              <CreateClassForm />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
